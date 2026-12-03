const {
  PrismaClient,
  FlightStatus,
  CabinClass,
  SeatStatus,
} = require('@prisma/client');
const { parseIndianAirports } = require('./utils/parseAirports');

const SYNTHETIC_AIRLINES = [
  { code: 'SC', name: 'SkyConnect Airways' },
  { code: 'AV', name: 'AeroVista Airlines' },
  { code: 'CJ', name: 'CloudJet' },
  { code: 'BH', name: 'BlueHorizon Airways' },
  { code: 'SW', name: 'SwiftWings' },
];

const ROUTE_PAIRS = [
  ['DEL', 'BOM'],
  ['BOM', 'DEL'],
  ['DEL', 'BLR'],
  ['BLR', 'DEL'],
  ['BOM', 'BLR'],
  ['BLR', 'BOM'],
  ['DEL', 'HYD'],
  ['HYD', 'DEL'],
  ['DEL', 'CCU'],
  ['CCU', 'DEL'],
  ['BOM', 'MAA'],
  ['MAA', 'BOM'],
  ['BLR', 'HYD'],
  ['AMD', 'BOM'],
];

const TRAVEL_DAYS = 30;
const FLIGHTS_PER_ROUTE_PER_DAY = 3;
// Deterministic start date so repeated runs remain idempotent.
const SCHEDULE_START_DATE = '2026-12-04T00:00:00.000Z';
// Morning, afternoon, and evening departure offsets in minutes from 00:00 UTC.
const SLOT_BASE_MINUTES = [375, 795, 1155];

const SEAT_COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];
const CABIN_LAYOUT = [
  { startRow: 1, endRow: 2, cabinClass: CabinClass.FIRST },
  { startRow: 3, endRow: 5, cabinClass: CabinClass.BUSINESS },
  { startRow: 6, endRow: 8, cabinClass: CabinClass.PREMIUM_ECONOMY },
  { startRow: 9, endRow: 20, cabinClass: CabinClass.ECONOMY },
];
const SEATS_PER_FLIGHT = 20 * SEAT_COLUMNS.length; // 120 seats

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function roundCurrency(value) {
  return Number(value.toFixed(2));
}

function buildSeatTemplatesForFlight(flight) {
  const fareByCabin = {
    [CabinClass.FIRST]: flight.firstClassFare,
    [CabinClass.BUSINESS]: flight.businessFare,
    [CabinClass.PREMIUM_ECONOMY]: flight.premiumEconomyFare,
    [CabinClass.ECONOMY]: flight.economyFare,
  };

  const seats = [];
  for (const section of CABIN_LAYOUT) {
    for (let row = section.startRow; row <= section.endRow; row += 1) {
      for (const col of SEAT_COLUMNS) {
        seats.push({
          flightId: flight.id,
          seatNumber: `${row}${col}`,
          cabinClass: section.cabinClass,
          status: SeatStatus.AVAILABLE,
          price: fareByCabin[section.cabinClass],
        });
      }
    }
  }
  return seats;
}

function buildSyntheticPlan() {
  const airports = parseIndianAirports();
  const airportByCode = new Map(airports.map((a) => [a.code, a]));

  const routes = ROUTE_PAIRS.map(([originCode, destCode]) => {
    const origin = airportByCode.get(originCode);
    const destination = airportByCode.get(destCode);
    if (!origin || !destination || originCode === destCode) {
      throw new Error(`Invalid route pair: ${originCode} -> ${destCode}`);
    }
    const distanceKm = haversineKm(
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude
    );
    const estimatedDurationMinutes = Math.max(
      45,
      Math.round((distanceKm / 780) * 60 + 30)
    );
    return {
      originCode,
      destinationCode: destCode,
      distanceKm,
      estimatedDurationMinutes,
    };
  });

  const startMs = Date.parse(SCHEDULE_START_DATE);
  const flights = [];

  for (let dayIdx = 0; dayIdx < TRAVEL_DAYS; dayIdx += 1) {
    for (let routeIdx = 0; routeIdx < routes.length; routeIdx += 1) {
      const route = routes[routeIdx];
      for (let slotIdx = 0; slotIdx < FLIGHTS_PER_ROUTE_PER_DAY; slotIdx += 1) {
        const airline =
          SYNTHETIC_AIRLINES[
            (routeIdx + dayIdx + slotIdx) % SYNTHETIC_AIRLINES.length
          ];
        const staggerMinutes = ((routeIdx * 17 + dayIdx * 7) % 45);
        const departureMs =
          startMs +
          dayIdx * 86400000 +
          (SLOT_BASE_MINUTES[slotIdx] + staggerMinutes) * 60000;
        const arrivalMs =
          departureMs + route.estimatedDurationMinutes * 60000;

        const baseFare = roundCurrency(
          2600 + route.distanceKm * 3.1 + slotIdx * 350
        );
        const taxes = roundCurrency(baseFare * 0.18);
        const flightNumber = `${airline.code}-${100 + routeIdx * 10 + slotIdx}`;

        flights.push({
          airlineCode: airline.code,
          originCode: route.originCode,
          destinationCode: route.destinationCode,
          flightNumber,
          departureTime: new Date(departureMs),
          arrivalTime: new Date(arrivalMs),
          baseFare,
          taxes,
          economyFare: baseFare,
          premiumEconomyFare: roundCurrency(baseFare * 1.45),
          businessFare: roundCurrency(baseFare * 2.6),
          firstClassFare: roundCurrency(baseFare * 4.0),
          stops: 0,
          status: FlightStatus.SCHEDULED,
          totalSeats: SEATS_PER_FLIGHT,
          availableSeats: SEATS_PER_FLIGHT,
        });
      }
    }
  }

  return {
    airports,
    airlines: SYNTHETIC_AIRLINES,
    routes,
    flights,
    seatsPerFlight: SEATS_PER_FLIGHT,
  };
}

async function main() {
  const prisma = new PrismaClient();
  const plan = buildSyntheticPlan();

  try {
    console.log(
      `Seeding SkyBook: ${plan.airports.length} airports, ${plan.airlines.length} airlines, ${plan.routes.length} routes, ${plan.flights.length} flights...`
    );

    const airportIdByCode = new Map();
    for (const airport of plan.airports) {
      const record = await prisma.airport.upsert({
        where: { code: airport.code },
        update: {},
        create: {
          code: airport.code,
          name: airport.name,
          city: airport.city,
          country: airport.country,
          timezone: airport.timezone,
        },
      });
      airportIdByCode.set(record.code, record.id);
    }

    const airlineIdByCode = new Map();
    for (const airline of plan.airlines) {
      const record = await prisma.airline.upsert({
        where: { code: airline.code },
        update: {},
        create: {
          code: airline.code,
          name: airline.name,
        },
      });
      airlineIdByCode.set(record.code, record.id);
    }

    const routeIdByKey = new Map();
    for (const route of plan.routes) {
      const originAirportId = airportIdByCode.get(route.originCode);
      const destinationAirportId = airportIdByCode.get(route.destinationCode);
      const record = await prisma.route.upsert({
        where: {
          originAirportId_destinationAirportId: {
            originAirportId,
            destinationAirportId,
          },
        },
        update: {},
        create: {
          originAirportId,
          destinationAirportId,
          distanceKm: route.distanceKm,
          estimatedDurationMinutes: route.estimatedDurationMinutes,
        },
      });
      routeIdByKey.set(`${route.originCode}->${route.destinationCode}`, record.id);
    }

    const flightRows = plan.flights.map((f) => ({
      airlineId: airlineIdByCode.get(f.airlineCode),
      routeId: routeIdByKey.get(`${f.originCode}->${f.destinationCode}`),
      flightNumber: f.flightNumber,
      departureTime: f.departureTime,
      arrivalTime: f.arrivalTime,
      baseFare: f.baseFare,
      taxes: f.taxes,
      economyFare: f.economyFare,
      premiumEconomyFare: f.premiumEconomyFare,
      businessFare: f.businessFare,
      firstClassFare: f.firstClassFare,
      stops: f.stops,
      status: f.status,
      totalSeats: f.totalSeats,
      availableSeats: f.availableSeats,
    }));

    const FLIGHT_BATCH_SIZE = 500;
    for (let i = 0; i < flightRows.length; i += FLIGHT_BATCH_SIZE) {
      await prisma.flight.createMany({
        data: flightRows.slice(i, i + FLIGHT_BATCH_SIZE),
        skipDuplicates: true,
      });
    }

    const seededFlights = await prisma.flight.findMany({
      where: {
        departureTime: {
          gte: new Date(SCHEDULE_START_DATE),
        },
      },
      select: {
        id: true,
        economyFare: true,
        premiumEconomyFare: true,
        businessFare: true,
        firstClassFare: true,
        _count: { select: { seats: true } },
      },
    });

    const flightsNeedingSeats = seededFlights.filter(
      (f) => f._count.seats < SEATS_PER_FLIGHT
    );

    console.log(
      `Seat sync: ${flightsNeedingSeats.length} of ${seededFlights.length} flights need seat insertion.`
    );

    const SEAT_BATCH_SIZE = 500;
    let seatBatch = [];
    let flightsProcessed = 0;
    let seatBatchesInserted = 0;

    for (const flight of flightsNeedingSeats) {
      seatBatch.push(...buildSeatTemplatesForFlight(flight));
      flightsProcessed += 1;

      while (seatBatch.length >= SEAT_BATCH_SIZE) {
        const chunk = seatBatch.splice(0, SEAT_BATCH_SIZE);
        await prisma.seat.createMany({
          data: chunk,
          skipDuplicates: true,
        });
        seatBatchesInserted += 1;
        if (seatBatchesInserted % 25 === 0) {
          console.log(
            `Seat progress: ${flightsProcessed}/${flightsNeedingSeats.length} flights queued, ${seatBatchesInserted} batches inserted.`
          );
        }
      }
    }

    if (seatBatch.length > 0) {
      await prisma.seat.createMany({
        data: seatBatch,
        skipDuplicates: true,
      });
      seatBatchesInserted += 1;
    }

    console.log(
      `Seat insertion finished: ${flightsProcessed} flights processed across ${seatBatchesInserted} batches.`
    );

    const [
      airportCount,
      airlineCount,
      routeCount,
      flightCount,
      seatCount,
    ] = await prisma.$transaction([
      prisma.airport.count(),
      prisma.airline.count(),
      prisma.route.count(),
      prisma.flight.count(),
      prisma.seat.count(),
    ]);

    const verifiedFlights = await prisma.flight.findMany({
      where: {
        departureTime: {
          gte: new Date(SCHEDULE_START_DATE),
        },
      },
      select: {
        id: true,
        _count: { select: { seats: true } },
      },
    });

    const incompleteFlights = verifiedFlights
      .filter((f) => f._count.seats < SEATS_PER_FLIGHT)
      .map((f) => ({ id: f.id, seatCount: f._count.seats }));

    if (incompleteFlights.length > 0) {
      console.error('Incomplete flight seat inventories:', incompleteFlights);
      throw new Error(
        `Verification failed: ${incompleteFlights.length} flight(s) have fewer than ${SEATS_PER_FLIGHT} seats.`
      );
    }

    console.log('Seed complete. Current database counts:', {
      airports: airportCount,
      airlines: airlineCount,
      routes: routeCount,
      flights: flightCount,
      seats: seatCount,
    });
    console.log(
      `Verified ${verifiedFlights.length} seeded flights each have ${SEATS_PER_FLIGHT} seats.`
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}

module.exports = {
  SYNTHETIC_AIRLINES,
  ROUTE_PAIRS,
  SEATS_PER_FLIGHT,
  buildSyntheticPlan,
  buildSeatTemplatesForFlight,
};
