const bcrypt = require('bcryptjs');
const { UserRole } = require('@prisma/client');
const defaultPrisma = require('../db');

/**
 * Bootstraps the initial ADMIN account from environment variables.
 * Never overwrites existing users or auto-promotes PASSENGER accounts.
 */
async function bootstrapAdmin({
  prismaClient = defaultPrisma,
  env = process.env,
  logger = console,
} = {}) {
  const email = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  const fullName = String(env.ADMIN_NAME || '').trim();

  if (!email || !password || !fullName) {
    logger.warn(
      'Admin bootstrap skipped: ADMIN_EMAIL, ADMIN_PASSWORD, and ADMIN_NAME must all be set.'
    );
    return { status: 'skipped', reason: 'missing_env' };
  }

  try {
    const existing = await prismaClient.user.findUnique({
      where: { email },
      select: { id: true, email: true, role: true },
    });

    if (existing) {
      if (existing.role !== UserRole.ADMIN) {
        logger.warn(
          `Admin bootstrap warning: user "${existing.email}" already exists with role ${existing.role}; refusing to auto-promote or modify.`
        );
        return { status: 'conflict_non_admin', user: existing };
      }

      logger.info(`Admin bootstrap: account "${existing.email}" already exists.`);
      return { status: 'exists', user: existing };
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await prismaClient.user.create({
      data: {
        email,
        passwordHash,
        fullName,
        role: UserRole.ADMIN,
      },
      select: { id: true, email: true, role: true },
    });

    logger.info(`Admin bootstrap: created ADMIN account "${created.email}".`);
    return { status: 'created', user: created };
  } catch (err) {
    if (err && err.code === 'P2002') {
      logger.info(`Admin bootstrap: account "${email}" already exists.`);
      return { status: 'exists', user: { email, role: UserRole.ADMIN } };
    }
    logger.error(
      'Admin bootstrap failed:',
      err && err.message ? err.message : err
    );
    return { status: 'error', error: err };
  }
}

module.exports = { bootstrapAdmin };
