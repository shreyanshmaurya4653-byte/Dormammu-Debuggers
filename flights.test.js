const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const { CabinClass, FlightStatus, UserRole } = require('@prisma/client');

process.env.JWT_SECRET = 'test-skybook-jwt-secret';

const prisma = require('../src/db');
const app = require('../src/index');
const { signToken } = require('../src/middleware/auth');

const airports = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    code: 'DEL',
    name: 'Indira Gandhi International Airport',
    city: 'New Delhi',
    country: 'India',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    code: 'BOM',
    name: 'Chhatrapati Shivaji Maharaj International Airport',
    city: 'Mumbai',
    country: 'India',
  },
];

const airlines = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    code: 'SC',
    name: 'SkyConnect Airways',
    logoUrl: null,
  },
];

const routes = [
  {
    id: '44444444-4444-4444-8444-444444444444',
    originAirportId: airports[0].id,
    destinationAirportId: airports[1].id,
    originAirport: airports[0],
    destinationAirport: airports[1],
  },
];

const passengerUser = {
  id: '55555555-5555-4555-8555-555555555555',
  email: 'passenger@skybook.test',
  fullName: 'Test Passenger',
  role: UserRole.PASSENGER,
};

const adminUser = {
  id: '66666666-6666-4666-8666-666666666666',
  email: 'admin@skybook.test',
  fullName: 'Test Admin',
  role: UserRole.ADMIN,
};

let flightsStore = [];
let seatsStore = [];

const orig = {
  userFindUnique: prisma.user.findUnique.bind(prisma.user),
  airportFindMany: prisma.airport.findMany.bind(prisma.airport),
  airportFindUnique: prisma.airport.findUnique.bind(prisma.airport),
  airlineFindUnique: prisma.airline.findUnique.bind(prisma.airline),
  routeFindUnique: prisma.route.findUnique.bind(prisma.route),
  flightFindMany: prisma.flight.findMany.bind(prisma.flight),
  flightFindUnique: prisma.flight.findUnique.bind(prisma.flight),
  flightCreate: prisma.flight.create.bind(prisma.flight),
  flightUpdate: prisma.flight.update.bind(prisma.flight),
  seatCreateMany: prisma.seat.createMany.bind(prisma.seat),
  transaction: prisma.$transaction.bind(prisma),
};

prisma.user.findUnique = async ({ where }) => {
  if (where.id === passengerUser.id) return passengerUser;
  if (where.id === adminUser.id) return adminUser;
  return null;
};

prisma.airport.findMany = async (args = {}) => {
  const or = args.where && args.where.OR;
  if (!or) return airports;
  const q = or[0].code.contains.toLowerCase();
  return airports.filter(
    (a) =>
      a.code.toLowerCase().includes(q) ||
      a.name.toLowerCase().includes(q) ||
      a.city.toLowerCase().includes(q)
  );
};

prisma.airport.findUnique = async ({ where }) =>
  airports.find((a) => a.code === where.code) || null;

prisma.airline.findUnique = async ({ where }) =>
  airlines.find((a) => a.id === where.id) || null;

prisma.route.findUnique = async ({ where }) =>
  routes.find((r) => r.id === where.id) || null;

prisma.flight.findMany = async (args = {}) => {
  const w = args.where || {};
  return flightsStore.filter((f) => {
    if (w.route) {
      if (f.route.originAirportId !== w.route.originAirportId) return false;
      if (f.route.destinationAirportId !== w.route.destinationAirportId) return false;
    }
    if (w.departureTime) {
      const t = new Date(f.departureTime).getTime();
      if (w.departureTime.gte && t < w.departureTime.gte.getTime()) return false;
      if (w.departureTime.lt && t >= w.departureTime.lt.getTime()) return false;
    }
    if (w.status && w.status.not && f.status === w.status.not) return false;
    if (w.availableSeats && w.availableSeats.gte !== undefined) {
      if (f.availableSeats < w.availableSeats.gte) return false;
    }
    return true;
  });
};

prisma.flight.findUnique = async ({ where }) =>
  flightsStore.find((f) => f.id === where.id) || null;

prisma.flight.create = async ({ data }) => {
  const created = {
    id: crypto.randomUUID(),
    ...data,
    airline: airlines.find((a) => a.id === data.airlineId),
    route: routes.find((r) => r.id === data.routeId),
  };
  flightsStore.push(created);
  return created;
};

prisma.flight.update = async ({ where, data }) => {
  const idx = flightsStore.findIndex((f) => f.id === where.id);
  if (idx === -1) return null;
  flightsStore[idx] = { ...flightsStore[idx], ...data };
  return flightsStore[idx];
};

prisma.seat.createMany = async ({ data }) => {
  seatsStore.push(...data);
  return { count: data.length };
};

prisma.$transaction = async (fn) => fn(prisma);

after(async () => {
  prisma.user.findUnique = orig.userFindUnique;
  prisma.airport.findMany = orig.airportFindMany;
  prisma.airport.findUnique = orig.airportFindUnique;
  prisma.airline.findUnique = orig.airlineFindUnique;
  prisma.route.findUnique = orig.routeFindUnique;
  prisma.flight.findMany = orig.flightFindMany;
  prisma.flight.findUnique = orig.flightFindUnique;
  prisma.flight.create = orig.flightCreate;
  prisma.flight.update = orig.flightUpdate;
  prisma.seat.createMany = orig.seatCreateMany;
  prisma.$transaction = orig.transaction;
  await prisma.$disconnect();
});

beforeEach(() => {
  seatsStore = [];
  flightsStore = [
    {
      id: '77777777-7777-4777-8777-777777777777',
      airlineId: airlines[0].id,
      routeId: routes[0].id,
      flightNumber: 'SC-101',
      departureTime: new Date('2026-12-04T06:30:00.000Z'),
      arrivalTime: new Date('2026-12-04T08:40:00.000Z'),
      baseFare: 6000,
      taxes: 1080,
      economyFare: 6000,
      premiumEconomyFare: 8700,
      businessFare: 15600,
      firstClassFare: 24000,
      stops: 0,
      status: FlightStatus.SCHEDULED,
      totalSeats: 120,
      availableSeats: 120,
      airline: airlines[0],
      route: routes[0],
    },
    {
      id: '88888888-8888-4888-8888-888888888888',
      airlineId: airlines[0].id,
      routeId: routes[0].id,
      flightNumber: 'SC-102',
      departureTime: new Date('2026-12-04T14:00:00.000Z'),
      arrivalTime: new Date('2026-12-04T16:10:00.000Z'),
      baseFare: 6500,
      taxes: 1170,
      economyFare: 6500,
      premiumEconomyFare: 9425,
      businessFare: 16900,
      firstClassFare: 26000,
      stops: 0,
      status: FlightStatus.CANCELLED,
      totalSeats: 120,
      availableSeats: 120,
      airline: airlines[0],
      route: routes[0],
    },
  ];
});

describe('SkyBook Flight & Airport APIs (Phase 3)', () => {
  it('lists all airports', async () => {
    const res = await request(app).get('/api/airports');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);
    assert.equal(res.body[0].code, 'DEL');
  });

  it('autocompletes airports by query', async () => {
    const res = await request(app).get('/api/airports/search?q=del');
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 1);
    assert.equal(res.body[0].code, 'DEL');
  });

  it('searches flights with valid parameters and excludes CANCELLED flights', async () => {
    const res = await request(app).get(
      '/api/flights/search?origin=DEL&destination=BOM&date=2026-12-04&passengers=2&cabinClass=ECONOMY'
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 1);
    assert.equal(res.body.flights[0].flightNumber, 'SC-101');
    assert.equal(res.body.flights[0].fare, 6000);
    assert.equal(res.body.flights[0].totalFare, (6000 + 1080) * 2);
  });

  it('rejects flight search with invalid airport codes', async () => {
    const res = await request(app).get(
      '/api/flights/search?origin=XYZ&destination=BOM&date=2026-12-04'
    );
    assert.equal(res.status, 400);
    assert.match(res.body.error, /invalid origin or destination/i);
  });

  it('returns empty result when no flights match', async () => {
    const res = await request(app).get(
      '/api/flights/search?origin=DEL&destination=BOM&date=2026-12-25'
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.count, 0);
    assert.deepEqual(res.body.flights, []);
  });

  it('selects cabin-class fare properly for BUSINESS and FIRST', async () => {
    const biz = await request(app).get(
      '/api/flights/search?origin=DEL&destination=BOM&date=2026-12-04&cabinClass=BUSINESS'
    );
    assert.equal(biz.status, 200);
    assert.equal(biz.body.flights[0].fare, 15600);
    assert.equal(biz.body.flights[0].cabinClass, CabinClass.BUSINESS);

    const first = await request(app).get(
      '/api/flights/search?origin=DEL&destination=BOM&date=2026-12-04&cabinClass=FIRST'
    );
    assert.equal(first.status, 200);
    assert.equal(first.body.flights[0].fare, 24000);
  });

  it('returns flight details and handles invalid/nonexistent IDs', async () => {
    const ok = await request(app).get(
      '/api/flights/77777777-7777-4777-8777-777777777777'
    );
    assert.equal(ok.status, 200);
    assert.equal(ok.body.flightNumber, 'SC-101');
    assert.equal(ok.body.fares.BUSINESS, 15600);
    assert.equal(ok.body.availableSeats, 120);

    const badId = await request(app).get('/api/flights/not-a-uuid');
    assert.equal(badId.status, 400);

    const missing = await request(app).get(
      '/api/flights/99999999-9999-4999-8999-999999999999'
    );
    assert.equal(missing.status, 404);
  });

  it('allows ADMIN to list flights', async () => {
    const token = signToken(adminUser);
    const res = await request(app)
      .get('/api/admin/flights')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.length, 2);
  });

  it('blocks PASSENGER from creating admin flight with 403', async () => {
    const token = signToken(passengerUser);
    const res = await request(app)
      .post('/api/admin/flights')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    assert.equal(res.status, 403);
  });

  it('allows ADMIN to create a flight with consistent seat inventory', async () => {
    const token = signToken(adminUser);
    const res = await request(app)
      .post('/api/admin/flights')
      .set('Authorization', `Bearer ${token}`)
      .send({
        flightNumber: 'SC-205',
        airlineId: airlines[0].id,
        routeId: routes[0].id,
        departureTime: '2026-12-10T09:00:00.000Z',
        arrivalTime: '2026-12-10T11:15:00.000Z',
        baseFare: 5200,
        taxes: 936,
        totalSeats: 120,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.flightNumber, 'SC-205');
    assert.equal(res.body.totalSeats, 120);
    assert.equal(res.body.availableSeats, 120);
    assert.equal(seatsStore.length, 120);
  });

  it('allows ADMIN to cancel a flight without deleting it', async () => {
    const token = signToken(adminUser);
    const res = await request(app)
      .patch('/api/admin/flights/77777777-7777-4777-8777-777777777777/cancel')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.status, FlightStatus.CANCELLED);
  });
});
