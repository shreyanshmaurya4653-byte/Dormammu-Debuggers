const express = require('express');
const { CabinClass, FlightStatus } = require('@prisma/client');
const prisma = require('../db');

const router = express.Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_CABIN_CLASSES = new Set(Object.values(CabinClass));

function resolveCabinFare(flight, cabinClass) {
  const baseFare = Number(flight.baseFare);
  switch (cabinClass) {
    case CabinClass.FIRST:
      return Number(flight.firstClassFare ?? baseFare * 4);
    case CabinClass.BUSINESS:
      return Number(flight.businessFare ?? baseFare * 2.6);
    case CabinClass.PREMIUM_ECONOMY:
      return Number(flight.premiumEconomyFare ?? baseFare * 1.45);
    case CabinClass.ECONOMY:
    default:
      return Number(flight.economyFare ?? baseFare);
  }
}

function formatFlightSummary(flight, cabinClass, passengers = 1) {
  const fare = Number(resolveCabinFare(flight, cabinClass).toFixed(2));
  const taxes = Number(Number(flight.taxes).toFixed(2));
  const durationMinutes = Math.round(
    (new Date(flight.arrivalTime).getTime() -
      new Date(flight.departureTime).getTime()) /
      60000
  );

  return {
    id: flight.id,
    flightNumber: flight.flightNumber,
    airline: flight.airline,
    originAirport: flight.route.originAirport,
    destinationAirport: flight.route.destinationAirport,
    departureTime: flight.departureTime,
    arrivalTime: flight.arrivalTime,
    durationMinutes,
    stops: flight.stops,
    status: flight.status,
    cabinClass,
    fare,
    taxes,
    totalFarePerPassenger: Number((fare + taxes).toFixed(2)),
    totalFare: Number(((fare + taxes) * passengers).toFixed(2)),
    availableSeats: flight.availableSeats,
    totalSeats: flight.totalSeats,
  };
}

const AIRPORT_SELECT = {
  id: true,
  code: true,
  name: true,
  city: true,
  country: true,
};

router.get('/airports', async (req, res, next) => {
  try {
    const airports = await prisma.airport.findMany({
      select: AIRPORT_SELECT,
      orderBy: { city: 'asc' },
    });
    return res.json(airports);
  } catch (err) {
    return next(err);
  }
});

router.get('/airports/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      const airports = await prisma.airport.findMany({
        select: AIRPORT_SELECT,
        orderBy: { city: 'asc' },
      });
      return res.json(airports);
    }

    const airports = await prisma.airport.findMany({
      where: {
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
          { city: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: AIRPORT_SELECT,
      orderBy: { city: 'asc' },
    });
    return res.json(airports);
  } catch (err) {
    return next(err);
  }
});

router.get('/flights/search', async (req, res, next) => {
  try {
    const originCode = String(req.query.origin || '').trim().toUpperCase();
    const destinationCode = String(req.query.destination || '')
      .trim()
      .toUpperCase();
    const dateStr = String(req.query.date || '').trim();
    const passengersRaw = req.query.passengers ?? '1';
    const passengers = Number(passengersRaw);
    const cabinClass = String(req.query.cabinClass || CabinClass.ECONOMY)
      .trim()
      .toUpperCase();

    if (!originCode || !destinationCode) {
      return res.status(400).json({
        error: 'origin and destination airport codes are required',
      });
    }

    if (originCode === destinationCode) {
      return res.status(400).json({
        error: 'origin and destination airports must be different',
      });
    }

    if (!DATE_REGEX.test(dateStr) || Number.isNaN(Date.parse(`${dateStr}T00:00:00.000Z`))) {
      return res.status(400).json({
        error: 'date must be a valid YYYY-MM-DD string',
      });
    }

    if (!Number.isInteger(passengers) || passengers < 1) {
      return res.status(400).json({
        error: 'passengers must be a positive integer',
      });
    }

    if (!VALID_CABIN_CLASSES.has(cabinClass)) {
      return res.status(400).json({
        error: `cabinClass must be one of: ${Array.from(VALID_CABIN_CLASSES).join(', ')}`,
      });
    }

    const [originAirport, destinationAirport] = await Promise.all([
      prisma.airport.findUnique({
        where: { code: originCode },
        select: AIRPORT_SELECT,
      }),
      prisma.airport.findUnique({
        where: { code: destinationCode },
        select: AIRPORT_SELECT,
      }),
    ]);

    if (!originAirport || !destinationAirport) {
      return res.status(400).json({
        error: 'Invalid origin or destination airport code',
      });
    }

    const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
    const dayEnd = new Date(dayStart.getTime() + 86400000);

    const flights = await prisma.flight.findMany({
      where: {
        route: {
          originAirportId: originAirport.id,
          destinationAirportId: destinationAirport.id,
        },
        departureTime: {
          gte: dayStart,
          lt: dayEnd,
        },
        status: {
          not: FlightStatus.CANCELLED,
        },
        availableSeats: {
          gte: passengers,
        },
      },
      include: {
        airline: {
          select: { id: true, code: true, name: true, logoUrl: true },
        },
        route: {
          include: {
            originAirport: { select: AIRPORT_SELECT },
            destinationAirport: { select: AIRPORT_SELECT },
          },
        },
      },
      orderBy: { departureTime: 'asc' },
    });

    const formatted = flights.map((f) =>
      formatFlightSummary(f, cabinClass, passengers)
    );

    return res.json({
      origin: originAirport,
      destination: destinationAirport,
      date: dateStr,
      passengers,
      cabinClass,
      count: formatted.length,
      flights: formatted,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/flights/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid flight ID format' });
    }

    const flight = await prisma.flight.findUnique({
      where: { id },
      include: {
        airline: {
          select: { id: true, code: true, name: true, logoUrl: true },
        },
        route: {
          include: {
            originAirport: { select: AIRPORT_SELECT },
            destinationAirport: { select: AIRPORT_SELECT },
          },
        },
      },
    });

    if (!flight) {
      return res.status(404).json({ error: 'Flight not found' });
    }

    const durationMinutes = Math.round(
      (new Date(flight.arrivalTime).getTime() -
        new Date(flight.departureTime).getTime()) /
        60000
    );

    return res.json({
      id: flight.id,
      flightNumber: flight.flightNumber,
      airline: flight.airline,
      originAirport: flight.route.originAirport,
      destinationAirport: flight.route.destinationAirport,
      departureTime: flight.departureTime,
      arrivalTime: flight.arrivalTime,
      durationMinutes,
      stops: flight.stops,
      status: flight.status,
      fares: {
        baseFare: Number(flight.baseFare),
        taxes: Number(flight.taxes),
        ECONOMY: resolveCabinFare(flight, CabinClass.ECONOMY),
        PREMIUM_ECONOMY: resolveCabinFare(flight, CabinClass.PREMIUM_ECONOMY),
        BUSINESS: resolveCabinFare(flight, CabinClass.BUSINESS),
        FIRST: resolveCabinFare(flight, CabinClass.FIRST),
      },
      availableSeats: flight.availableSeats,
      totalSeats: flight.totalSeats,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
