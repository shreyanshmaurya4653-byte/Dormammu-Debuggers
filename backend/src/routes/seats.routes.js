const express = require('express');
const { CabinClass, SeatStatus } = require('@prisma/client');
const prisma = require('../db');
const { requireAuth } = require('../middleware/auth');
const { SEAT_HOLD_MINUTES } = require('../config');

const router = express.Router();

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseSeatSortKey(seatNumber) {
  const match = /^(\d+)([A-Z]+)$/i.exec(seatNumber || '');
  if (!match) return { row: 9999, col: seatNumber || '' };
  return { row: Number.parseInt(match[1], 10), col: match[2].toUpperCase() };
}

function compareSeats(a, b) {
  const ka = parseSeatSortKey(a.seatNumber);
  const kb = parseSeatSortKey(b.seatNumber);
  if (ka.row !== kb.row) return ka.row - kb.row;
  return ka.col.localeCompare(kb.col);
}

function sanitizeSeat(seat) {
  const isLocked = seat.status === SeatStatus.LOCKED;
  return {
    id: seat.id,
    seatNumber: seat.seatNumber,
    cabinClass: seat.cabinClass,
    status: seat.status,
    price: seat.price !== null && seat.price !== undefined ? Number(seat.price) : null,
    isLocked,
    lockedUntil: isLocked ? seat.lockedUntil : null,
  };
}

/**
 * Releases expired LOCKED seats for a flight and increments Flight.availableSeats
 * by the exact count released inside the same transaction.
 */
async function releaseExpiredLocksForFlight(tx, flightId, now) {
  const released = await tx.seat.updateMany({
    where: {
      flightId,
      status: SeatStatus.LOCKED,
      lockedUntil: { lte: now },
    },
    data: {
      status: SeatStatus.AVAILABLE,
      lockedByUserId: null,
      lockedUntil: null,
      version: { increment: 1 },
    },
  });

  if (released.count > 0) {
    await tx.flight.update({
      where: { id: flightId },
      data: { availableSeats: { increment: released.count } },
    });
  }

  return released.count;
}

router.get('/flights/:id/seats', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ error: 'Invalid flight ID format' });
    }

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const flight = await tx.flight.findUnique({
        where: { id },
        select: { id: true, flightNumber: true, totalSeats: true, availableSeats: true },
      });

      if (!flight) return null;

      const releasedCount = await releaseExpiredLocksForFlight(tx, id, now);

      const refreshedFlight =
        releasedCount > 0
          ? await tx.flight.findUnique({
              where: { id },
              select: { id: true, flightNumber: true, totalSeats: true, availableSeats: true },
            })
          : flight;

      const seats = await tx.seat.findMany({
        where: { flightId: id },
        select: {
          id: true,
          seatNumber: true,
          cabinClass: true,
          status: true,
          price: true,
          lockedUntil: true,
        },
      });

      return { flight: refreshedFlight, seats };
    });

    if (!result) {
      return res.status(404).json({ error: 'Flight not found' });
    }

    const sortedSeats = [...result.seats].sort(compareSeats);
    const cabins = {
      [CabinClass.FIRST]: [],
      [CabinClass.BUSINESS]: [],
      [CabinClass.PREMIUM_ECONOMY]: [],
      [CabinClass.ECONOMY]: [],
    };

    for (const seat of sortedSeats) {
      if (!cabins[seat.cabinClass]) {
        cabins[seat.cabinClass] = [];
      }
      cabins[seat.cabinClass].push(sanitizeSeat(seat));
    }

    return res.json({
      flightId: result.flight.id,
      flightNumber: result.flight.flightNumber,
      totalSeats: result.flight.totalSeats,
      availableSeats: result.flight.availableSeats,
      cabins,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/seats/lock', requireAuth, async (req, res, next) => {
  try {
    const seatId = String((req.body && req.body.seatId) || '').trim();
    if (!UUID_REGEX.test(seatId)) {
      return res.status(400).json({ error: 'Valid seatId (UUID) is required' });
    }

    const userId = req.user.id;
    const now = new Date();
    const lockExpiresAt = new Date(
      now.getTime() + SEAT_HOLD_MINUTES * 60 * 1000
    );

    const outcome = await prisma.$transaction(async (tx) => {
      const seat = await tx.seat.findUnique({
        where: { id: seatId },
        select: {
          id: true,
          flightId: true,
          seatNumber: true,
          cabinClass: true,
          status: true,
          price: true,
          lockedUntil: true,
          lockedByUserId: true,
        },
      });

      if (!seat) {
        return { status: 404, body: { error: 'Seat not found' } };
      }

      if (
        seat.status === SeatStatus.BOOKED ||
        seat.status === SeatStatus.BLOCKED
      ) {
        return {
          status: 409,
          body: { error: `Seat is ${seat.status.toLowerCase()} and cannot be locked` },
        };
      }

      const lockedFromAvailable = await tx.seat.updateMany({
        where: {
          id: seatId,
          status: SeatStatus.AVAILABLE,
        },
        data: {
          status: SeatStatus.LOCKED,
          lockedByUserId: userId,
          lockedUntil: lockExpiresAt,
          version: { increment: 1 },
        },
      });

      if (lockedFromAvailable.count === 1) {
        await tx.flight.update({
          where: { id: seat.flightId },
          data: { availableSeats: { decrement: 1 } },
        });
        const updated = await tx.seat.findUnique({
          where: { id: seatId },
          select: {
            id: true,
            flightId: true,
            seatNumber: true,
            cabinClass: true,
            status: true,
            price: true,
            lockedUntil: true,
          },
        });
        return { status: 200, body: { seat: sanitizeSeat(updated) } };
      }

      const takeoverExpired = await tx.seat.updateMany({
        where: {
          id: seatId,
          status: SeatStatus.LOCKED,
          lockedUntil: { lte: now },
        },
        data: {
          status: SeatStatus.LOCKED,
          lockedByUserId: userId,
          lockedUntil: lockExpiresAt,
          version: { increment: 1 },
        },
      });

      if (takeoverExpired.count === 1) {
        const updated = await tx.seat.findUnique({
          where: { id: seatId },
          select: {
            id: true,
            flightId: true,
            seatNumber: true,
            cabinClass: true,
            status: true,
            price: true,
            lockedUntil: true,
          },
        });
        return { status: 200, body: { seat: sanitizeSeat(updated) } };
      }

      return {
        status: 409,
        body: { error: 'Seat is already locked by another user or unavailable' },
      };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    return next(err);
  }
});

router.post('/seats/release', requireAuth, async (req, res, next) => {
  try {
    const seatId = String((req.body && req.body.seatId) || '').trim();
    if (!UUID_REGEX.test(seatId)) {
      return res.status(400).json({ error: 'Valid seatId (UUID) is required' });
    }

    const userId = req.user.id;

    const outcome = await prisma.$transaction(async (tx) => {
      const seat = await tx.seat.findUnique({
        where: { id: seatId },
        select: {
          id: true,
          flightId: true,
          seatNumber: true,
          cabinClass: true,
          status: true,
          price: true,
          lockedByUserId: true,
          lockedUntil: true,
        },
      });

      if (!seat) {
        return { status: 404, body: { error: 'Seat not found' } };
      }

      if (
        seat.status === SeatStatus.BOOKED ||
        seat.status === SeatStatus.BLOCKED
      ) {
        return {
          status: 409,
          body: { error: 'Booked or blocked seats cannot be released' },
        };
      }

      if (seat.status === SeatStatus.AVAILABLE) {
        return {
          status: 409,
          body: { error: 'Seat is not currently locked' },
        };
      }

      if (seat.lockedByUserId !== userId) {
        return {
          status: 403,
          body: { error: 'Forbidden: only the lock owner can release this seat' },
        };
      }

      const released = await tx.seat.updateMany({
        where: {
          id: seatId,
          status: SeatStatus.LOCKED,
          lockedByUserId: userId,
        },
        data: {
          status: SeatStatus.AVAILABLE,
          lockedByUserId: null,
          lockedUntil: null,
          version: { increment: 1 },
        },
      });

      if (released.count === 0) {
        return {
          status: 409,
          body: { error: 'Seat lock could not be released' },
        };
      }

      await tx.flight.update({
        where: { id: seat.flightId },
        data: { availableSeats: { increment: 1 } },
      });

      const updated = await tx.seat.findUnique({
        where: { id: seatId },
        select: {
          id: true,
          flightId: true,
          seatNumber: true,
          cabinClass: true,
          status: true,
          price: true,
          lockedUntil: true,
        },
      });

      return { status: 200, body: { seat: sanitizeSeat(updated) } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
