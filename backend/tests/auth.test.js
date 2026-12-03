const { describe, it, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const request = require('supertest');
const { UserRole } = require('@prisma/client');

process.env.JWT_SECRET = 'test-skybook-jwt-secret';

const prisma = require('../src/db');
const app = require('../src/index');
const { signToken, verifyToken } = require('../src/middleware/auth');

const usersById = new Map();
const usersByEmail = new Map();

const originalFindUnique = prisma.user.findUnique.bind(prisma.user);
const originalCreate = prisma.user.create.bind(prisma.user);

function pickFields(user, select) {
  if (!user) return null;
  if (!select) return { ...user };
  const result = {};
  for (const [key, enabled] of Object.entries(select)) {
    if (enabled) result[key] = user[key];
  }
  return result;
}

prisma.user.findUnique = async ({ where, select }) => {
  let user = null;
  if (where.id) user = usersById.get(where.id) || null;
  else if (where.email) user = usersByEmail.get(where.email) || null;
  return pickFields(user, select);
};

prisma.user.create = async ({ data }) => {
  if (usersByEmail.has(data.email)) {
    const err = new Error('Unique constraint failed');
    err.code = 'P2002';
    throw err;
  }
  const user = {
    id: crypto.randomUUID(),
    fullName: data.fullName,
    email: data.email,
    passwordHash: data.passwordHash,
    phone: data.phone || null,
    role: data.role || UserRole.PASSENGER,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  usersById.set(user.id, user);
  usersByEmail.set(user.email, user);
  return { ...user };
};

after(async () => {
  prisma.user.findUnique = originalFindUnique;
  prisma.user.create = originalCreate;
  await prisma.$disconnect();
});

beforeEach(() => {
  usersById.clear();
  usersByEmail.clear();
});

describe('SkyBook Authentication & RBAC (Phase 2)', () => {
  it('registers a new passenger, normalizes email, and ignores client-supplied ADMIN role', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: '  Aarav Sharma  ',
        email: '  Aarav.Sharma@Example.COM ',
        password: 'password123',
        role: 'ADMIN',
      });

    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.fullName, 'Aarav Sharma');
    assert.equal(res.body.user.email, 'aarav.sharma@example.com');
    assert.equal(res.body.user.role, UserRole.PASSENGER);
    assert.equal(res.body.user.passwordHash, undefined);

    const decoded = verifyToken(res.body.token);
    assert.equal(decoded.id, res.body.user.id);
    assert.equal(decoded.role, UserRole.PASSENGER);
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/auth/register').send({
      fullName: 'Priya Nair',
      email: 'priya@example.com',
      password: 'password123',
    });

    const dup = await request(app).post('/api/auth/register').send({
      fullName: 'Priya Duplicate',
      email: 'PRIYA@example.com',
      password: 'password123',
    });

    assert.equal(dup.status, 409);
    assert.match(dup.body.error, /already registered/i);
  });

  it('logs in with valid credentials and returns JWT without passwordHash', async () => {
    await request(app).post('/api/auth/register').send({
      fullName: 'Rohan Mehta',
      email: 'rohan@example.com',
      password: 'secret123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: '  ROHAN@Example.com ',
      password: 'secret123',
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'rohan@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('rejects incorrect password with 401', async () => {
    await request(app).post('/api/auth/register').send({
      fullName: 'Rohan Mehta',
      email: 'rohan@example.com',
      password: 'secret123',
    });

    const res = await request(app).post('/api/auth/login').send({
      email: 'rohan@example.com',
      password: 'wrong-password',
    });

    assert.equal(res.status, 401);
    assert.match(res.body.error, /invalid/i);
  });

  it('rejects missing JWT on protected route with 401', async () => {
    const res = await request(app).get('/api/auth/me');
    assert.equal(res.status, 401);
  });

  it('rejects invalid JWT with 401', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(res.status, 401);
  });

  it('rejects expired JWT with 401', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Expired User',
      email: 'expired@example.com',
      password: 'password123',
    });
    const expiredToken = signToken(reg.body.user, { expiresIn: '-10s' });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(res.status, 401);
  });

  it('rejects valid JWT if user no longer exists in database', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Ghost User',
      email: 'ghost@example.com',
      password: 'password123',
    });
    usersById.delete(reg.body.user.id);
    usersByEmail.delete(reg.body.user.email);

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    assert.equal(res.status, 401);
    assert.match(res.body.error, /no longer exists/i);
  });

  it('blocks PASSENGER from admin-only route with 403', async () => {
    const reg = await request(app).post('/api/auth/register').send({
      fullName: 'Regular Passenger',
      email: 'passenger@example.com',
      password: 'password123',
    });

    const res = await request(app)
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${reg.body.token}`);
    assert.equal(res.status, 403);
  });

  it('allows ADMIN user to access admin-only route with 200', async () => {
    const adminUser = {
      id: crypto.randomUUID(),
      fullName: 'SkyBook Admin',
      email: 'admin@skybook.local',
      passwordHash: 'hashed',
      phone: null,
      role: UserRole.ADMIN,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    usersById.set(adminUser.id, adminUser);
    usersByEmail.set(adminUser.email, adminUser);

    const token = signToken(adminUser);
    const res = await request(app)
      .get('/api/auth/admin-check')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.user.role, UserRole.ADMIN);
  });
});
