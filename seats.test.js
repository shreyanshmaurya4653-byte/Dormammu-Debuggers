const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { CabinClass, SeatStatus, UserRole } = require('@prisma/client');

process.env.JWT_SECRET = 'test-skybook-jwt-secret';

const prisma = require('../src/db');
const app = require('../src/index');
const { signToken } = require('../src/middleware/auth');

const userA = {
  id: '10000000-0000-4000-8000-000000000001',
  email: 'usera@skybook.test',
  fullName: 'User A',
  role: UserRole.PASSENGER,
};

const userB = {
  id: '10000000-0000-4000-8000-000000000002',
  email: 'userb@skybook.test',
  fullName: 'User B',
  role: UserRole.PASSENGER,
};

const flightId = '20000000-0000-4000-8000-000000000001';
const seat1AId = '30000000-0000-4000-8000-000000000001';
const seat9AId = '30000000-0000-4000-8000-000000000002';
const seat9BId = '30000000-0000-4000-8000-000000000003';

let flightsStore = [];
let seatsStore = [];

const orig = {
  userFindUnique: prisma.user.findUnique.bind(prisma.user),
  flightFindUnique: prisma.flight.findUnique.bind(prisma.flight),
  flightUpdate: prisma.flight.update.bind(prisma.flight),
  seatFindMany: prisma.seat.findMany.bind(prisma.seat),
  seatFindUnique: prisma.seat.findUnique.bind(prisma.seat),
  seatUpdateMany: prisma.seat.updateMany.bind(prisma.seat),
  transaction: prisma.$transaction.bind(prisma),
};

function matchesWhere(seat, where) {
  if (where.id && seat.id !== where.id) return false;
  if (where.flightId && seat.flightId !== where.flightId) return false;
  if (where.status && seat.status !== where.status) return false;
  if (where.lockedByUserId !== undefined && seat.lockedByUserId !== where.lockedByUserId) {
    return false;
  }
  if (where.lockedUntil && where.lockedUntil.lte) {
    if (!seat.lockedUntil || seat.lockedUntil.getTime() > where.lockedUntil.lte.getTime()) {
      return false;
    }
  }
  return true;
}

prisma.user.findUnique = async ({ where }) => {
  if (where.id === userA.id) return userA;
  if (where.id === userB.id) return userB;
  return null;
};

prisma.flight.findUnique = async ({ where }) => {
  const f = flightsStore.find((x) => x.id === where.id);
  return f ? { ...f } : null;
};

prisma.flight.update = async ({ where, data }) => {
  const f = flightsStore.find((x) => x.id === where.id);
  if (!f) return null;
  if (data.availableSeats && data.availableSeats.increment) {
    f.availableSeats += data.availableSeats.increment;
  }
  if (data.availableSeats && data.availableSeats.decrement) {
    f.availableSeats -= data.availableSeats.decrement;
  }
  return { ...f };
};

prisma.seat.findMany = async ({ where }) =>
  seatsStore.filter((s) => !where || !where.flightId || s.flightId === where.flightId).map((s) => ({ ...s }));

prisma.seat.findUnique = async ({ where }) => {
  const s = seatsStore.find((x) => x.id === where.id);
  return s ? { ...s } : null;
};

prisma.seat.updateMany = async ({ where, data }) => {
  let count = 0;
  for (const s of seatsStore) {
    if (matchesWhere(s, where)) {
      if (data.status !== undefined) s.status = data.status;
      if (data.lockedByUserId !== undefined) s.lockedByUserId = data.lockedByUserId;
      if (data.lockedUntil !== undefined) s.lockedUntil = data.lockedUntil;
      if (data.version && data.version.increment) s.version += data.version.increment;
      count += 1;
    }
  }
  return { count };
};

prisma.$transaction = async (fn) => fn(prisma);

after(async () => {
  prisma.user.findUnique = orig.userFindUnique;
  prisma.flight.findUnique = orig.flightFindUnique;
  prisma.flight.update = orig.flightUpdate;
  prisma.seat.findMany = orig.seatFindMany;
  prisma.seat.findUnique = orig.seatFindUnique;
  prisma.seat.updateMany = orig.seatUpdateMany;
  prisma.$transaction = orig.transaction;
  await prisma.$disconnect();
});

beforeEach(() => {
  flightsStore = [
    {
      id: flightId,
      flightNumber: 'SC-101',
      totalSeats: 3,
      availableSeats: 2,
    },
  ];
  seatsStore = [
    {
      id: seat1AId,
      flightId,
      seatNumber: '1A',
      cabinClass: CabinClass.FIRST,
      status: SeatStatus.AVAILABLE,
      price: 24000,
      version: 0,
      lockedUntil: null,
      lockedByUserId: null,
    },
    {
      id: seat9AId,
      flightId,
      seatNumber: '9A',
      cabinClass: CabinClass.ECONOMY,
      status: SeatStatus.AVAILABLE,
      price: 6000,
      version: 0,
      lockedUntil: null,
      lockedByUserId: null,
    },
    {
      id: seat9BId,
      flightId,
      seatNumber: '9B',
      cabinClass: CabinClass.ECONOMY,
      status: SeatStatus.BOOKED,
      price: 6000,
      version: 1,
      lockedUntil: null,
      lockedByUserId: null,
    },
  ];
});

describe('SkyBook Seat Inventory & Locking (Phase 4)', () => {
  it('retrieves seat map grouped by cabin class without exposing lock owners', async () => {
    const res = await request(app).get(`/api/flights/${flightId}/seats`);
    assert.equal(res.status, 200);
    assert.equal(res.body.totalSeats, 3);
    assert.equal(res.body.availableSeats, 2);
    assert.equal(res.body.cabins.FIRST.length, 1);
    assert.equal(res.body.cabins.ECONOMY.length, 2);
    assert.equal(res.body.cabins.FIRST[0].lockedByUserId, undefined);
  });

  it('handles invalid and nonexistent flight IDs on seat map', async () => {
    const bad = await request(app).get('/api/flights/not-a-uuid/seats');
    assert.equal(bad.status, 400);

    const missing = await request(app).get(
      '/api/flights/99999999-9999-4999-8999-999999999999/seats'
    );
    assert.equal(missing.status, 404);
  });

  it('locks an AVAILABLE seat for 10 minutes and decrements availableSeats', async () => {
    const tokenA = signToken(userA);
    const res = await request(app)
      .post('/api/seats/lock')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ seatId: seat1AId });

    assert.equal(res.status, 200);
    assert.equal(res.body.seat.status, SeatStatus.LOCKED);
    assert.equal(res.body.seat.isLocked, true);
    assert.ok(res.body.seat.lockedUntil);
    assert.equal(flightsStore[0].availableSeats, 1);
  });

  it('rejects locking an already locked seat with 409', async () => {
    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    await request(app)
      .post('/api/seats/lock')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ seatId: seat1AId });

    const second = await request(app)
      .post('/api/seats/lock')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ seatId: seat1AId });

    assert.equal(second.status, 409);
    assert.equal(flightsStore[0].availableSeats, 1);
  });

  it('allows only one user when two users simultaneously lock the same seat', async () => {
    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/seats/lock')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ seatId: seat9AId }),
      request(app)
        .post('/api/seats/lock')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ seatId: seat9AId }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [200, 409]);
    assert.equal(flightsStore[0].availableSeats, 1);
  });

  it('allows the lock owner to release a seat and restores availableSeats', async () => {
    const tokenA = signToken(userA);

    await request(app)
      .post('/api/seats/lock')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ seatId: seat1AId });
    assert.equal(flightsStore[0].availableSeats, 1);

    const rel = await request(app)
      .post('/api/seats/release')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ seatId: seat1AId });

    assert.equal(rel.status, 200);
    assert.equal(rel.body.seat.status, SeatStatus.AVAILABLE);
    assert.equal(rel.body.seat.isLocked, false);
    assert.equal(rel.body.seat.lockedUntil, null);
    assert.equal(flightsStore[0].availableSeats, 2);
  });

  it('prevents another user from releasing someone else’s lock (403)', async () => {
    const tokenA = signToken(userA);
    const tokenB = signToken(userB);

    await request(app)
      .post('/api/seats/lock')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ seatId: seat1AId });

    const rel = await request(app)
      .post('/api/seats/release')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ seatId: seat1AId });

    assert.equal(rel.status, 403);
    assert.equal(flightsStore[0].availableSeats, 1);
  });

  it('recovers expired locks on seat map and allows another user to lock an expired seat', async () => {
    seatsStore[0].status = SeatStatus.LOCKED;
    seatsStore[0].lockedByUserId = userA.id;
    seatsStore[0].lockedUntil = new Date(Date.now() - 60000);
    flightsStore[0].availableSeats = 1;

    // Seat map releases expired lock and synchronizes availableSeats
    const mapRes = await request(app).get(`/api/flights/${flightId}/seats`);
    assert.equal(mapRes.status, 200);
    assert.equal(mapRes.body.availableSeats, 2);
    assert.equal(mapRes.body.cabins.FIRST[0].status, SeatStatus.AVAILABLE);

    // Direct takeover of expired lock without prior seat map call
    seatsStore[0].status = SeatStatus.LOCKED;
    seatsStore[0].lockedByUserId = userA.id;
    seatsStore[0].lockedUntil = new Date(Date.now() - 60000);
    flightsStore[0].availableSeats = 1;

    const tokenB = signToken(userB);
    const lockRes = await request(app)
      .post('/api/seats/lock')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ seatId: seat1AId });

    assert.equal(lockRes.status, 200);
    assert.equal(seatsStore[0].lockedByUserId, userB.id);
    assert.equal(flightsStore[0].availableSeats, 1);
  });

  it('prevents booked seats from being released (409)', async () => {
    const tokenA = signToken(userA);
    const rel = await request(app)
      .post('/api/seats/release')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ seatId: seat9BId });

    assert.equal(rel.status, 409);
    assert.equal(flightsStore[0].availableSeats, 2);
  });
});
