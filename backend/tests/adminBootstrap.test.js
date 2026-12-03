const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const { UserRole } = require('@prisma/client');
const { bootstrapAdmin } = require('../src/utils/adminBootstrap');

function createMockPrisma() {
  const byEmail = new Map();
  let createCalls = 0;

  return {
    byEmail,
    getCreateCalls: () => createCalls,
    user: {
      findUnique: async ({ where }) => {
        const u = byEmail.get(where.email) || null;
        return u ? { ...u } : null;
      },
      create: async ({ data }) => {
        createCalls += 1;
        const user = {
          id: crypto.randomUUID(),
          email: data.email,
          passwordHash: data.passwordHash,
          fullName: data.fullName,
          role: data.role,
        };
        byEmail.set(user.email, user);
        return { id: user.id, email: user.email, role: user.role };
      },
    },
  };
}

function createSilentLogger() {
  const logs = { info: [], warn: [], error: [] };
  return {
    logs,
    info: (...args) => logs.info.push(args.join(' ')),
    warn: (...args) => logs.warn.push(args.join(' ')),
    error: (...args) => logs.error.push(args.join(' ')),
  };
}

describe('Admin Account Bootstrap', () => {
  let mockPrisma;
  let logger;

  beforeEach(() => {
    mockPrisma = createMockPrisma();
    logger = createSilentLogger();
  });

  it('skips bootstrap when required environment variables are missing', async () => {
    const res = await bootstrapAdmin({
      prismaClient: mockPrisma,
      env: { ADMIN_EMAIL: 'admin@example.com' },
      logger,
    });

    assert.equal(res.status, 'skipped');
    assert.equal(res.reason, 'missing_env');
    assert.equal(mockPrisma.getCreateCalls(), 0);
    assert.equal(logger.logs.warn.length, 1);
  });

  it('creates an ADMIN account with normalized email and bcrypt-hashed password', async () => {
    const rawPassword = 'StrongAdminPassword!123';
    const res = await bootstrapAdmin({
      prismaClient: mockPrisma,
      env: {
        ADMIN_EMAIL: '  Admin@Example.COM  ',
        ADMIN_PASSWORD: rawPassword,
        ADMIN_NAME: '  SkyBook Administrator  ',
      },
      logger,
    });

    assert.equal(res.status, 'created');
    assert.equal(res.user.email, 'admin@example.com');
    assert.equal(res.user.role, UserRole.ADMIN);
    assert.equal(mockPrisma.getCreateCalls(), 1);

    const stored = mockPrisma.byEmail.get('admin@example.com');
    assert.equal(stored.fullName, 'SkyBook Administrator');
    assert.notEqual(stored.passwordHash, rawPassword);
    assert.ok(stored.passwordHash.startsWith('$2'));
    assert.equal(await bcrypt.compare(rawPassword, stored.passwordHash), true);
  });

  it('does not modify an existing ADMIN account', async () => {
    mockPrisma.byEmail.set('admin@example.com', {
      id: crypto.randomUUID(),
      email: 'admin@example.com',
      passwordHash: 'existing-hash',
      fullName: 'Original Admin',
      role: UserRole.ADMIN,
    });

    const res = await bootstrapAdmin({
      prismaClient: mockPrisma,
      env: {
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: 'NewPassword123',
        ADMIN_NAME: 'Changed Name',
      },
      logger,
    });

    assert.equal(res.status, 'exists');
    assert.equal(mockPrisma.getCreateCalls(), 0);
    const stored = mockPrisma.byEmail.get('admin@example.com');
    assert.equal(stored.passwordHash, 'existing-hash');
    assert.equal(stored.fullName, 'Original Admin');
  });

  it('does not auto-promote an existing PASSENGER account and logs a warning', async () => {
    mockPrisma.byEmail.set('user@example.com', {
      id: crypto.randomUUID(),
      email: 'user@example.com',
      passwordHash: 'passenger-hash',
      fullName: 'Existing Passenger',
      role: UserRole.PASSENGER,
    });

    const res = await bootstrapAdmin({
      prismaClient: mockPrisma,
      env: {
        ADMIN_EMAIL: 'user@example.com',
        ADMIN_PASSWORD: 'AdminPassword123',
        ADMIN_NAME: 'SkyBook Administrator',
      },
      logger,
    });

    assert.equal(res.status, 'conflict_non_admin');
    assert.equal(mockPrisma.getCreateCalls(), 0);
    assert.equal(
      mockPrisma.byEmail.get('user@example.com').role,
      UserRole.PASSENGER
    );
    assert.equal(logger.logs.warn.length, 1);
    assert.match(logger.logs.warn[0], /refusing to auto-promote/i);
  });

  it('does not create duplicate admin accounts on repeated runs', async () => {
    const env = {
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'StrongAdminPassword!123',
      ADMIN_NAME: 'SkyBook Administrator',
    };

    const first = await bootstrapAdmin({
      prismaClient: mockPrisma,
      env,
      logger,
    });
    const second = await bootstrapAdmin({
      prismaClient: mockPrisma,
      env,
      logger,
    });

    assert.equal(first.status, 'created');
    assert.equal(second.status, 'exists');
    assert.equal(mockPrisma.getCreateCalls(), 1);
  });

  it('handles database errors safely without crashing startup', async () => {
    const failingPrisma = {
      user: {
        findUnique: async () => {
          throw new Error('P1001: Database unreachable');
        },
      },
    };

    const res = await bootstrapAdmin({
      prismaClient: failingPrisma,
      env: {
        ADMIN_EMAIL: 'admin@example.com',
        ADMIN_PASSWORD: 'StrongAdminPassword!123',
        ADMIN_NAME: 'SkyBook Administrator',
      },
      logger,
    });

    assert.equal(res.status, 'error');
    assert.equal(logger.logs.error.length, 1);
    assert.match(logger.logs.error[0], /Admin bootstrap failed/i);
  });
});
