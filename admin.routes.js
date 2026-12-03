const express = require('express');
const { CabinClass, FlightStatus, SeatStatus } = require('@prisma/client');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();
router.use('/admin', requireAuth, requireAdmin);

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SEAT_COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];

function buildSeatInventory(flightId, totalSeats, fares) {
  const seats = [];
  const totalRows = Math.ceil(totalSeats / SEAT_COLUMNS.length);

  for (let row = 1; row <= totalRows && seats.length < totalSeats; row += 1) {
    let cabinClass = CabinClass.ECONOMY;
    let price = fares.economyFare;
    if (row <= 2) {
      cabinClass = CabinClass.FIRST;
      price = fares.firstClassFare;
    } else if (row <= 5) {
      cabinClass = CabinClass.BUSINESS;
      price = fares.businessFare;
    } else if (row <= 8) {
      cabinClass = CabinClass.PREMIUM_ECONOMY;
      price = fares.premiumEconomyFare;
    }

    for (const col of SEAT_COLUMNS) {
      if (seats.length >= totalSeats) break;
      seats.push({
        flightId,
        seatNumber: `${row}${col}`,
        cabinClass,
        status: SeatStatus.AVAILABLE,
        price,
      });
    }
  }
  return seats;
}

router.get('/admin/flights', async (req, res, next) => {
  try {
    const flights = await prisma.flight.findMany({
      include: {
        airline: { select: { id: true, code: true, name: true } },
        route: {
          include: {
            originAirport: { select: { id: true, code: true, city: true } },
            destinationAirport: {
              select: { id: true, code: true, city: true },
            },
          },
        },
      },
      orderBy: { departureTime: 'asc' },
      take: 200,
    });
    return res.json(flights);
  } catch (err) {
    return next(err);
  }
});

router.post('/admin/flights', async (req, res, next) => {
  try {
    const body = req.body || {};
    const flightNumber = String(body.flightNumber || '').trim().toUpperCase();
    const airlineId = String(body.airlineId || '').trim();
    const routeId = String(body.routeId || '').trim();
    const departureTime = new Date(body.departureTime);
    const arrivalTime = new Date(body.arrivalTime);
    const baseFare = Number(body.baseFare);
    const taxes = body.taxes !== undefined ? Number(body.taxes) : 0;
    const stops = body.stops !== undefined ? Number(body.stops) : 0;
    const totalSeats =
      body.totalSeats !== undefined ? Number(body.totalSeats) : 120;

    if (!flightNumber || !UUID_REGEX.test(airlineId) || !UUID_REGEX.test(routeId)) {
      return res.status(400).json({
        error: 'Valid flightNumber, airlineId (UUID), and routeId (UUID) are required',
      });
    }

    if (
      Number.isNaN(departureTime.getTime()) ||
      Number.isNaN(arrivalTime.getTime()) ||
      departureTime >= arrivalTime
    ) {
      return res.status(400).json({
        error: 'Valid departureTime and arrivalTime (departureTime < arrivalTime) are required',
      });
    }

    if (
      !Number.isFinite(baseFare) ||
      baseFare < 0 ||
      !Number.isFinite(taxes) ||
      taxes < 0 ||
      !Number.isInteger(stops) ||
      stops < 0 ||
      !Number.isInteger(totalSeats) ||
      totalSeats <= 0
    ) {
      return res.status(400).json({
        error: 'baseFare >= 0, taxes >= 0, stops >= 0, and totalSeats > 0 are required',
      });
    }

    const [airline, route] = await Promise.all([
      prisma.airline.findUnique({ where: { id: airlineId }, select: { id: true } }),
      prisma.route.findUnique({ where: { id: routeId }, select: { id: true } }),
    ]);

    if (!airline) {
      return res.status(404).json({ error: 'Airline not found' });
    }
    if (!route) {
      return res.status(404).json({ error: 'Route not found' });
    }

    const economyFare =
      body.economyFare !== undefined ? Number(body.economyFare) : baseFare;
    const premiumEconomyFare =
      body.premiumEconomyFare !== undefined
        ? Number(body.premiumEconomyFare)
        : Number((baseFare * 1.45).toFixed(2));
    const businessFare =
      body.businessFare !== undefined
        ? Number(body.businessFare)
        : Number((baseFare * 2.6).toFixed(2));
    const firstClassFare =
      body.firstClassFare !== undefined
        ? Number(body.firstClassFare)
        : Number((baseFare * 4.0).toFixed(2));

    const createdFlight = await prisma.$transaction(async (tx) => {
      const flight = await tx.flight.create({
        data: {
          airlineId,
          routeId,
          flightNumber,
          departureTime,
          arrivalTime,
          baseFare,
          taxes,
          economyFare,
          premiumEconomyFare,
          businessFare,
          firstClassFare,
          stops,
          status: FlightStatus.SCHEDULED,
          totalSeats,
          availableSeats: totalSeats,
        },
        include: {
          airline: { select: { id: true, code: true, name: true } },
          route: {
            include: {
              originAirport: { select: { id: true, code: true, city: true } },
              destinationAirport: {
                select: { id: true, code: true, city: true },
              },
            },
          },
        },
      });

      const seats = buildSeatInventory(flight.id, totalSeats, {
        economyFare,
        premiumEconomyFare,
        businessFare,
        firstClassFare,
      });

      await tx.seat.createMany({ data: seats });
      return flight;
    });

    return res.status(201).json(createdFlight);
  } catch (err) {
    if (err && err.code === 'P2002') {
      return res.status(409).json({
        error: 'Flight with the same airline, flightNumber, and departureTime already exists',
      });
    }
    return next(err);
  }
});

router.patch('/admin/flights/:id/cancel', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'Invalid flight ID format' });
    const outcome = await prisma.$transaction(async (tx) => {
      const flight = await tx.flight.findUnique({ where: { id }, include: { route: true } });
      if (!flight) return null;
      await tx.flight.update({ where: { id }, data: { status: FlightStatus.CANCELLED } });
      const affected = await tx.booking.findMany({ where: { flightId: id, status: 'CONFIRMED' } });
      const offers = [];
      for (const booking of affected) {
        const alternative = await tx.flight.findFirst({
          where: { id: { not: id }, routeId: flight.routeId, status: { not: FlightStatus.CANCELLED }, departureTime: { gt: new Date() }, availableSeats: { gte: 1 } },
          orderBy: { departureTime: 'asc' }
        });
        offers.push(await tx.disruptionOffer.create({ data: { bookingId: booking.id, originalFlightId: id, alternativeFlightId: alternative?.id || null, status: 'PENDING' } }));
      }
      return { affectedBookings: affected.length, offers };
    });
    if (!outcome) return res.status(404).json({ error: 'Flight not found' });
    return res.json({ flightId: id, status: FlightStatus.CANCELLED, ...outcome });
  } catch (err) { return next(err); }
});

module.exports = router;
