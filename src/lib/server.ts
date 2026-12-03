import {
  AIRPORT_MAP,
  BASE_FLIGHTS,
  CAPACITY,
  DATES,
  SEATS,
  SEAT_MAP,
  baseBooked,
  breakdown,
  priceInsight,
  type Cabin,
  type Fare,
  type Flight,
  type Insight,
} from "./data";
import { comparePassword, hashPassword, signJWT, verifyJWT } from "./auth";
import * as gateway from "./gateway";
import { parseISODate, toISODate } from "./format";

/* =====================================================================
   SkyBook sandbox "server": a transactional inventory + booking engine.
   Seat inventory has ONE row per (flight_id, seat_number). Reservation is a
   conditional update AVAILABLE -> HELD -> BOOKED executed atomically.
   ===================================================================== */

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const HOLD_MS = 10 * 60 * 1000;
const DB_KEY = "skybook.sandbox.db.v3";

export type Role = "PASSENGER" | "ADMIN";
export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: number;
}
export type PublicUser = Omit<User, "passwordHash">;

export interface PassengerInfo {
  firstName: string;
  lastName: string;
  age: number;
  gender: "Male" | "Female" | "Other";
  seat: string;
}

export interface FareLine {
  seat: string;
  cabin: Cabin;
  base: number;
  gst: number;
  fee: number;
  seatFee: number;
  total: number;
}
export interface BookingFare {
  base: number;
  gst: number;
  fees: number;
  seatFees: number;
  total: number;
  lines: FareLine[];
}

export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED" | "EXPIRED" | "FAILED";

export interface BoardingPass {
  passenger: string;
  seat: string;
  gate: string;
  boardingTime: number;
  zone: string;
  seq: number;
  qr: string;
}

export interface Refund {
  id: string;
  amount: number;
  percent: number;
  reason: string;
  initiatedAt: number;
}

export interface Booking {
  id: string;
  pnr: string | null;
  userId: string;
  flightId: string;
  flight: Flight;
  seats: string[];
  passengers: PassengerInfo[];
  contact?: { email: string; phone: string };
  fare: BookingFare;
  status: BookingStatus;
  holdUntil: number;
  createdAt: number;
  confirmedAt?: number;
  cancelledAt?: number;
  cancelReason?: string;
  failureReason?: string;
  payment?: {
    orderId: string;
    paymentId?: string;
    signature?: string;
    method?: string;
    status: "CREATED" | "PAID" | "FAILED";
    verified: boolean;
    amount: number;
  };
  refund?: Refund;
  checkedIn?: boolean;
  checkedInAt?: number;
  checkinUnlocked?: boolean;
  boardingPasses?: BoardingPass[];
}

interface SeatRow {
  status: "HELD" | "BOOKED";
  bookingId: string | null;
  until?: number;
  by: string;
  at: number;
}

interface DB {
  users: User[];
  bookings: Booking[];
  seats: Record<string, SeatRow>;
  custom: Flight[];
  overrides: Record<string, Partial<Flight>>;
}

const seedDB = (): DB => ({
  users: [
    {
      id: "u_admin",
      name: "Aarav Admin",
      email: "admin@skybook.demo",
      passwordHash: "$2b$08$sGfPoPpev83wKgEUzgeKruP.BHVtetRuMtUjkwNWqzr1VugQxyPHK",
      role: "ADMIN",
      createdAt: Date.now(),
    },
    {
      id: "u_demo",
      name: "Priya Passenger",
      email: "passenger@skybook.demo",
      passwordHash: "$2b$08$HwVN83r8Ym0Qywwsg9peLuxX9zXsP8Zy.zkhpnivXy6UvgBzPAsZ6",
      role: "PASSENGER",
      createdAt: Date.now(),
    },
  ],
  bookings: [],
  seats: {},
  custom: [],
  overrides: {},
});

function loadDB(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const p = JSON.parse(raw) as DB;
      if (p && p.users && p.bookings && p.seats) return { ...seedDB(), ...p };
    }
  } catch {
    /* ignore */
  }
  return seedDB();
}

let db: DB = loadDB();
const listeners = new Set<() => void>();
export const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const notify = () => listeners.forEach((l) => l());

function persist() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* storage unavailable */
  }
  notify();
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === DB_KEY) {
      db = loadDB();
      notify();
    }
  });
}

export function resetDemoData() {
  try {
    localStorage.removeItem(DB_KEY);
    localStorage.removeItem("skybook.session");
    sessionStorage.clear();
  } catch {
    /* ignore */
  }
  db = seedDB();
  notify();
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const uid = (n = 10) => {
  const c = "abcdefghijklmnopqrstuvwxyz0123456789";
  let s = "";
  for (let i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
};
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const seatKey = (flightId: string, seat: string) => `${flightId}|${seat}`;

/* ---------- housekeeping: expire holds ---------- */
export function sweep() {
  const t = Date.now();
  let changed = false;
  for (const k of Object.keys(db.seats)) {
    const s = db.seats[k];
    if (s.status === "HELD" && s.until && s.until < t) {
      delete db.seats[k];
      changed = true;
    }
  }
  for (const b of db.bookings) {
    if (b.status === "PENDING" && b.holdUntil < t) {
      b.status = "EXPIRED";
      b.failureReason = "10-minute seat hold expired — seats released, no booking created.";
      changed = true;
    }
  }
  if (changed) persist();
}

/* ---------- flights ---------- */
const baseById = new Map<string, Flight>(BASE_FLIGHTS.map((f) => [f.id, f]));
const baseIndex = new Map<string, Flight[]>();
BASE_FLIGHTS.forEach((f) => {
  const k = `${f.from}-${f.to}-${f.date}`;
  const arr = baseIndex.get(k);
  if (arr) arr.push(f);
  else baseIndex.set(k, [f]);
});

const applyOv = (f: Flight): Flight => {
  const o = db.overrides[f.id];
  return o ? { ...f, ...o } : f;
};

export function getFlight(id: string): Flight | undefined {
  const b = baseById.get(id);
  if (b) return applyOv(b);
  const c = db.custom.find((x) => x.id === id);
  return c ? applyOv(c) : undefined;
}

export function flightsOn(from: string, to: string, date: string): Flight[] {
  const b = baseIndex.get(`${from}-${to}-${date}`) ?? [];
  const c = db.custom.filter((f) => f.from === from && f.to === to && f.date === date);
  return [...b, ...c].map(applyOv);
}

export function allFlights(): Flight[] {
  return [...BASE_FLIGHTS, ...db.custom].map(applyOv);
}

function liveCounts() {
  const m = new Map<string, { eco: number; biz: number }>();
  for (const k of Object.keys(db.seats)) {
    const [fid, seat] = k.split("|");
    const def = SEAT_MAP.get(seat);
    if (!def) continue;
    let c = m.get(fid);
    if (!c) {
      c = { eco: 0, biz: 0 };
      m.set(fid, c);
    }
    if (def.cabin === "BUSINESS") c.biz++;
    else c.eco++;
  }
  return m;
}

function counts(f: Flight, live?: Map<string, { eco: number; biz: number }>) {
  const base = baseBooked(f);
  const l = (live ?? liveCounts()).get(f.id) ?? { eco: 0, biz: 0 };
  return { eco: base.eco + l.eco, biz: base.biz + l.biz };
}

export interface FlightView extends Flight {
  avail: { ECONOMY: number; BUSINESS: number };
  fare: { ECONOMY: Fare; BUSINESS: Fare };
  insight: { ECONOMY: Insight; BUSINESS: Insight };
  loadFactor: number;
}

function toView(f: Flight, live?: Map<string, { eco: number; biz: number }>): FlightView {
  const c = counts(f, live);
  return {
    ...f,
    avail: { ECONOMY: CAPACITY.ECONOMY - c.eco, BUSINESS: CAPACITY.BUSINESS - c.biz },
    fare: { ECONOMY: breakdown(f.baseEco), BUSINESS: breakdown(f.baseBiz) },
    insight: {
      ECONOMY: priceInsight(f.from, f.to, f.baseEco, "ECONOMY"),
      BUSINESS: priceInsight(f.from, f.to, f.baseBiz, "BUSINESS"),
    },
    loadFactor: (c.eco + c.biz) / (CAPACITY.ECONOMY + CAPACITY.BUSINESS),
  };
}

export interface SearchParams {
  from: string;
  to: string;
  date: string;
  pax: number;
  cabin: Cabin;
}

export function searchFlights(p: SearchParams): FlightView[] {
  sweep();
  const live = liveCounts();
  const t = Date.now();
  return flightsOn(p.from, p.to, p.date)
    .filter((f) => f.status === "SCHEDULED" && f.dep > t)
    .map((f) => toView(f, live))
    .sort((a, b) => a.dep - b.dep);
}

export interface CalendarDay {
  fare: number;
  label: "LOW" | "TYPICAL" | "HIGH";
  flights: number;
  flightNo?: string;
}
export function cheapestByDate(from: string, to: string, cabin: Cabin, pax = 1) {
  sweep();
  const live = liveCounts();
  const t = Date.now();
  const byDate: Record<string, CalendarDay> = {};
  const fares: number[] = [];
  for (const date of DATES) {
    const list = flightsOn(from, to, date).filter((f) => f.status === "SCHEDULED" && f.dep > t);
    let best: { fare: number; no: string } | null = null;
    let n = 0;
    for (const f of list) {
      const v = toView(f, live);
      if (v.avail[cabin] < pax) continue;
      n++;
      const fare = v.fare[cabin].total;
      if (!best || fare < best.fare) best = { fare, no: f.flightNo };
    }
    if (best) {
      byDate[date] = { fare: best.fare, label: "TYPICAL", flights: n, flightNo: best.no };
      fares.push(best.fare);
    }
  }
  const sorted = [...fares].sort((a, b) => a - b);
  const p33 = sorted[Math.floor(sorted.length * 0.33)] ?? 0;
  const p66 = sorted[Math.floor(sorted.length * 0.66)] ?? 0;
  let cheapestDate: string | null = null;
  Object.entries(byDate).forEach(([d, v]) => {
    v.label = v.fare <= p33 ? "LOW" : v.fare >= p66 ? "HIGH" : "TYPICAL";
    if (!cheapestDate || v.fare < byDate[cheapestDate].fare) cheapestDate = d;
  });
  return { byDate, min: sorted[0] ?? 0, max: sorted[sorted.length - 1] ?? 0, cheapestDate: cheapestDate as string | null };
}

/* ---------- seat inventory (atomic) ---------- */
export type SeatStatus = "AVAILABLE" | "HELD" | "BOOKED";

export function seatStatusMap(f: { id: string; from: string; to: string }): Record<string, SeatStatus> {
  const base = baseBooked(f).set;
  const out: Record<string, SeatStatus> = {};
  for (const s of SEATS) {
    const row = db.seats[seatKey(f.id, s.id)];
    out[s.id] = base.has(s.id) ? "BOOKED" : row ? (row.status === "BOOKED" ? "BOOKED" : "HELD") : "AVAILABLE";
  }
  return out;
}

function isAvailable(f: { id: string; from: string; to: string }, seat: string) {
  return SEAT_MAP.has(seat) && !baseBooked(f).set.has(seat) && !db.seats[seatKey(f.id, seat)];
}

/** BEGIN; check every seat; conditional UPDATE AVAILABLE->HELD; COMMIT (all or nothing). */
function atomicReserve(f: Flight, seats: string[], row: Omit<SeatRow, "at">) {
  const bad = seats.filter((s) => !isAvailable(f, s));
  if (bad.length) throw new ApiError(409, `Seat ${bad.join(", ")} unavailable — someone else just reserved it.`);
  const at = Date.now();
  for (const s of seats) db.seats[seatKey(f.id, s)] = { ...row, at };
  persist();
}

function releaseSeats(b: Booking) {
  for (const s of b.seats) {
    const k = seatKey(b.flightId, s);
    const r = db.seats[k];
    if (r && r.bookingId === b.id) delete db.seats[k];
  }
}

function priceSeats(f: Flight, seats: string[]): BookingFare {
  const lines: FareLine[] = seats.map((id) => {
    const def = SEAT_MAP.get(id)!;
    const b = breakdown(def.cabin === "BUSINESS" ? f.baseBiz : f.baseEco);
    return { seat: id, cabin: def.cabin, base: b.base, gst: b.gst, fee: b.fee, seatFee: def.fee, total: b.total + def.fee };
  });
  const sum = (k: keyof FareLine) => lines.reduce((a, l) => a + (l[k] as number), 0);
  return { base: sum("base"), gst: sum("gst"), fees: sum("fee"), seatFees: sum("seatFee"), total: sum("total"), lines };
}

/* ---------- auth helpers ---------- */
const pub = (u: User): PublicUser => {
  const { passwordHash, ...rest } = u;
  void passwordHash;
  return rest;
};

function authed(token?: string | null): User {
  if (!token) throw new ApiError(401, "Authentication required — please sign in.");
  const claims = verifyJWT(token);
  if (!claims) throw new ApiError(401, "Session expired or invalid token — please sign in again.");
  const u = db.users.find((x) => x.id === claims.sub);
  if (!u) throw new ApiError(401, "Account not found.");
  return u;
}
function requireAdmin(u: User) {
  if (u.role !== "ADMIN") throw new ApiError(403, "403 Forbidden — this API requires the airline admin role.");
}

/* ---------- refunds & check-in policy ---------- */
export function refundPolicy(dep: number, at = Date.now()) {
  const h = (dep - at) / 3600000;
  const percent = h >= 72 ? 90 : h >= 24 ? 75 : h >= 4 ? 50 : 25;
  return percent;
}
export const REFUND_TIERS = [
  { label: "72h or more before departure", percent: 90 },
  { label: "24h – 72h before departure", percent: 75 },
  { label: "4h – 24h before departure", percent: 50 },
  { label: "Under 4h before departure", percent: 25 },
];
/** 0 = initiated, 1 = processing at bank, 2 = credited (accelerated for demo). */
export function refundStage(r: Refund, at = Date.now()) {
  const s = (at - r.initiatedAt) / 1000;
  return s < 6 ? 0 : s < 16 ? 1 : 2;
}

export function checkinWindow(b: Booking, at = Date.now()) {
  const opens = b.flight.dep - 48 * 3600000;
  const closes = b.flight.dep - 60 * 60000;
  const open = (at >= opens || !!b.checkinUnlocked) && at <= closes;
  return { opens, closes, open, closed: at > closes };
}

const PNR_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newPNR() {
  for (;;) {
    let s = "";
    for (let i = 0; i < 6; i++) s += PNR_CHARS[Math.floor(Math.random() * PNR_CHARS.length)];
    if (!db.bookings.some((b) => b.pnr === s)) return s;
  }
}

function findOwned(user: User, id: string): Booking {
  const b = db.bookings.find((x) => x.id === id || x.pnr === id);
  if (!b) throw new ApiError(404, "Booking not found.");
  if (b.userId !== user.id && user.role !== "ADMIN") throw new ApiError(403, "This booking belongs to another passenger.");
  return b;
}

function doCancel(b: Booking, percent: number, reason: string) {
  releaseSeats(b);
  const amount = Math.round((b.fare.total * percent) / 100);
  b.status = "CANCELLED";
  b.cancelledAt = Date.now();
  b.cancelReason = reason;
  b.refund = { id: "rfnd_" + uid(12), amount, percent, reason, initiatedAt: Date.now() };
}

/* =====================================================================
   REST-style API (async, with simulated latency)
   ===================================================================== */
export const api = {
  /* ---- auth ---- */
  async register(input: { name: string; email: string; password: string }) {
    await sleep(500);
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (name.length < 2) throw new ApiError(422, "Please enter your full name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(422, "Enter a valid email address.");
    if (input.password.length < 6) throw new ApiError(422, "Password must be at least 6 characters.");
    if (db.users.some((u) => u.email === email)) throw new ApiError(409, "An account with this email already exists.");
    const user: User = {
      id: "u_" + uid(8),
      name,
      email,
      passwordHash: await hashPassword(input.password),
      role: "PASSENGER",
      createdAt: Date.now(),
    };
    db.users.push(user);
    persist();
    return { token: signJWT({ sub: user.id, role: user.role, name: user.name, email: user.email }), user: pub(user) };
  },

  async login(input: { email: string; password: string }) {
    await sleep(450);
    const email = input.email.trim().toLowerCase();
    const user = db.users.find((u) => u.email === email);
    if (!user || !(await comparePassword(input.password, user.passwordHash)))
      throw new ApiError(401, "Invalid email or password.");
    return { token: signJWT({ sub: user.id, role: user.role, name: user.name, email: user.email }), user: pub(user) };
  },

  async me(token: string) {
    return pub(authed(token));
  },

  /* ---- discovery ---- */
  async search(p: SearchParams) {
    await sleep(750);
    return searchFlights(p);
  },

  async flight(id: string) {
    sweep();
    const f = getFlight(id);
    if (!f) throw new ApiError(404, "Flight not found.");
    return toView(f);
  },

  async seatMap(flightId: string) {
    sweep();
    const f = getFlight(flightId);
    if (!f) throw new ApiError(404, "Flight not found.");
    return { flight: toView(f), status: seatStatusMap(f) };
  },

  /* ---- seat reservation + pending booking ---- */
  async holdSeats(token: string | null, input: { flightId: string; seats: string[] }) {
    await sleep(450);
    const user = authed(token);
    sweep();
    const f = getFlight(input.flightId);
    if (!f) throw new ApiError(404, "Flight not found.");
    if (f.status === "CANCELLED") throw new ApiError(409, "This flight has been cancelled by the airline.");
    if (f.dep < Date.now()) throw new ApiError(409, "This flight has already departed.");
    const seats = Array.from(new Set(input.seats));
    if (seats.length < 1 || seats.length > 9) throw new ApiError(422, "Select between 1 and 9 seats.");
    if (seats.some((s) => !SEAT_MAP.has(s))) throw new ApiError(422, "Invalid seat number.");
    const id = "bk_" + uid(10);
    const holdUntil = Date.now() + HOLD_MS;
    atomicReserve(f, seats, { status: "HELD", bookingId: id, until: holdUntil, by: user.id });
    const booking: Booking = {
      id,
      pnr: null,
      userId: user.id,
      flightId: f.id,
      flight: clone(f),
      seats,
      passengers: [],
      fare: priceSeats(f, seats),
      status: "PENDING",
      holdUntil,
      createdAt: Date.now(),
    };
    db.bookings.push(booking);
    persist();
    return clone(booking);
  },

  async getBooking(token: string | null, idOrPnr: string) {
    const user = authed(token);
    sweep();
    return clone(findOwned(user, idOrPnr));
  },

  async myBookings(token: string | null) {
    await sleep(250);
    const user = authed(token);
    sweep();
    return clone(db.bookings.filter((b) => b.userId === user.id)).sort((a, b) => b.createdAt - a.createdAt);
  },

  async releaseHold(token: string | null, bookingId: string) {
    const user = authed(token);
    const b = findOwned(user, bookingId);
    if (b.status === "PENDING") {
      releaseSeats(b);
      b.status = "CANCELLED";
      b.cancelledAt = Date.now();
      b.cancelReason = "Hold released by passenger — no payment taken.";
      persist();
    }
    return clone(b);
  },

  /* ---- payment ---- */
  async createOrder(
    token: string | null,
    bookingId: string,
    input: { passengers: Omit<PassengerInfo, "seat">[]; contact: { email: string; phone: string } }
  ) {
    await sleep(500);
    const user = authed(token);
    sweep();
    const b = findOwned(user, bookingId);
    if (b.status === "EXPIRED") throw new ApiError(410, "Your 10-minute seat hold expired. Seats were released.");
    if (b.status !== "PENDING") throw new ApiError(409, `Booking is already ${b.status}.`);
    if (input.passengers.length !== b.seats.length) throw new ApiError(422, "Passenger count must match selected seats.");
    for (const p of input.passengers) {
      if (p.firstName.trim().length < 1 || p.lastName.trim().length < 1) throw new ApiError(422, "Enter first and last name for every passenger.");
      if (!(p.age >= 0 && p.age <= 120)) throw new ApiError(422, "Enter a valid age for every passenger.");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contact.email)) throw new ApiError(422, "Enter a valid contact email.");
    if (!/^\d{10}$/.test(input.contact.phone.replace(/\D/g, ""))) throw new ApiError(422, "Enter a valid 10-digit phone number.");
    b.passengers = input.passengers.map((p, i) => ({ ...p, firstName: p.firstName.trim(), lastName: p.lastName.trim(), seat: b.seats[i] }));
    b.contact = input.contact;
    // Fare is always computed by the server from the held seats — never trusted from the browser.
    const orderId = gateway.newOrderId();
    b.payment = { orderId, status: "CREATED", verified: false, amount: b.fare.total };
    persist();
    return { orderId, amount: b.fare.total * 100, currency: "INR", keyId: gateway.KEY_ID };
  },

  async verifyPayment(token: string | null, bookingId: string, resp: gateway.PaymentResponse, method: string) {
    await sleep(1100);
    const user = authed(token);
    sweep();
    const b = findOwned(user, bookingId);
    if (b.status === "CONFIRMED") return clone(b);
    if (b.status === "EXPIRED") {
      throw new ApiError(410, "Hold expired before verification — seats released. Any sandbox charge is auto-reversed.");
    }
    if (b.status !== "PENDING" || !b.payment) throw new ApiError(409, `Booking is ${b.status}; cannot verify payment.`);
    const okOrder = resp.razorpay_order_id === b.payment.orderId;
    const okSig = gateway.verifySignature(resp.razorpay_order_id, resp.razorpay_payment_id, resp.razorpay_signature);
    if (!okOrder || !okSig) {
      b.status = "FAILED";
      b.failureReason = "Payment signature verification failed on the server — booking NOT confirmed, no e-ticket issued.";
      b.payment.status = "FAILED";
      releaseSeats(b);
      persist();
      throw new ApiError(400, b.failureReason);
    }
    // conditional update HELD(by this booking) -> BOOKED
    for (const s of b.seats) {
      const r = db.seats[seatKey(b.flightId, s)];
      if (!r || r.bookingId !== b.id || r.status !== "HELD") {
        b.status = "FAILED";
        b.failureReason = `Seat ${s} is no longer held — booking not confirmed.`;
        releaseSeats(b);
        persist();
        throw new ApiError(409, b.failureReason);
      }
    }
    for (const s of b.seats) {
      const r = db.seats[seatKey(b.flightId, s)];
      r.status = "BOOKED";
      delete r.until;
    }
    b.status = "CONFIRMED";
    b.pnr = newPNR();
    b.confirmedAt = Date.now();
    b.payment = {
      ...b.payment,
      paymentId: resp.razorpay_payment_id,
      signature: resp.razorpay_signature,
      method,
      status: "PAID",
      verified: true,
    };
    persist();
    return clone(b);
  },

  async reportPaymentFailure(token: string | null, bookingId: string, reason: string) {
    await sleep(350);
    const user = authed(token);
    const b = findOwned(user, bookingId);
    if (b.status === "PENDING") {
      b.status = "FAILED";
      b.failureReason = reason;
      if (b.payment) b.payment.status = "FAILED";
      releaseSeats(b);
      persist();
    }
    return clone(b);
  },

  /* ---- trips ---- */
  async cancelBooking(token: string | null, bookingId: string) {
    await sleep(600);
    const user = authed(token);
    sweep();
    const b = findOwned(user, bookingId);
    if (b.status !== "CONFIRMED") throw new ApiError(409, `Only confirmed bookings can be cancelled (this one is ${b.status}).`);
    if (b.flight.dep < Date.now()) throw new ApiError(409, "This flight has already departed.");
    if (b.checkedIn) throw new ApiError(409, "Cancellation is not allowed after web check-in.");
    const admin = user.role === "ADMIN" && b.userId !== user.id;
    doCancel(b, admin ? 100 : refundPolicy(b.flight.dep), admin ? "Cancelled by airline admin — full refund." : "Cancelled by passenger.");
    persist();
    return clone(b);
  },

  async unlockCheckin(token: string | null, bookingId: string) {
    const user = authed(token);
    const b = findOwned(user, bookingId);
    b.checkinUnlocked = true;
    persist();
    return clone(b);
  },

  async checkIn(token: string | null, bookingId: string) {
    await sleep(900);
    const user = authed(token);
    sweep();
    const b = findOwned(user, bookingId);
    if (b.status !== "CONFIRMED") throw new ApiError(409, "Only confirmed bookings can check in.");
    if (b.checkedIn) return clone(b);
    const w = checkinWindow(b);
    if (!w.open) throw new ApiError(409, w.closed ? "Web check-in has closed (1 hour before departure)." : "Web check-in opens 48 hours before departure.");
    const f = b.flight;
    b.boardingPasses = b.passengers.map((p, i) => ({
      passenger: `${p.firstName} ${p.lastName}`.toUpperCase(),
      seat: p.seat,
      gate: f.gate,
      boardingTime: f.dep - 45 * 60000,
      zone: SEAT_MAP.get(p.seat)?.cabin === "BUSINESS" ? "Priority" : (SEAT_MAP.get(p.seat)?.row ?? 99) <= 17 ? "Zone 1" : "Zone 2",
      seq: 10 + i + Math.floor(Math.random() * 40),
      qr: `SKYBOOK|BP|${b.pnr}|${p.seat}|${f.flightNo}|${f.date}|${f.from}${f.to}|GATE ${f.gate}`,
    }));
    b.checkedIn = true;
    b.checkedInAt = Date.now();
    persist();
    return clone(b);
  },

  /* ---- simulation helpers ---- */
  async rivalTake(flightId: string, seat?: string) {
    const f = getFlight(flightId);
    if (!f) return null;
    let target = seat;
    if (!target || !isAvailable(f, target)) {
      const free = SEATS.filter((s) => isAvailable(f, s.id));
      if (!free.length) return null;
      target = free[Math.floor(Math.random() * free.length)].id;
    }
    db.seats[seatKey(f.id, target)] = { status: "BOOKED", bookingId: null, by: "rival", at: Date.now() };
    persist();
    return target;
  },

  async raceSeat(seat: string, log: (who: "A" | "B", kind: string, msg: string) => void) {
    const flightId = "LAB-DEMO";
    const k = seatKey(flightId, seat);
    const run = async (who: "A" | "B", latency: number) => {
      log(who, "request", `POST /api/seats/reserve  { seat: "${seat}" }`);
      await sleep(latency);
      log(who, "begin", "BEGIN TRANSACTION");
      const row = db.seats[k];
      log(who, "check", `SELECT status FROM seat_inventory WHERE flight_id AND seat_number='${seat}' → ${row ? row.status : "AVAILABLE"}`);
      if (!row) {
        db.seats[k] = { status: "BOOKED", bookingId: null, by: "LAB-" + who, at: Date.now() };
        persist();
        log(who, "win", `UPDATE … SET status='HELD' WHERE status='AVAILABLE' → 1 row affected · COMMIT`);
        return "WIN" as const;
      }
      log(who, "lose", `UPDATE … WHERE status='AVAILABLE' → 0 rows affected · ROLLBACK · 409 "Seat unavailable"`);
      return "LOSE" as const;
    };
    const la = 40 + Math.floor(Math.random() * 120);
    const lb = 40 + Math.floor(Math.random() * 120);
    const [a, b] = await Promise.all([run("A", la), run("B", lb)]);
    return { A: a, B: b, latency: { A: la, B: lb } };
  },

  resetLab() {
    for (const k of Object.keys(db.seats)) if (k.startsWith("LAB-DEMO|")) delete db.seats[k];
    persist();
  },

  /* ---- admin ---- */
  async adminStats(token: string | null) {
    await sleep(450);
    requireAdmin(authed(token));
    sweep();
    const live = liveCounts();
    const cap = CAPACITY.ECONOMY + CAPACITY.BUSINESS;
    const routeAgg = new Map<string, { from: string; to: string; flights: number; sold: number; cap: number; revenue: number }>();
    const daily = new Map<string, { sold: number; cap: number; revenue: number }>();
    const buckets = [0, 0, 0, 0, 0];
    let revenue = 0;
    let sold = 0;
    let capTotal = 0;
    let flights = 0;
    let cancelled = 0;
    for (const f of allFlights()) {
      if (f.status === "CANCELLED") {
        cancelled++;
        continue;
      }
      const c = counts(f, live);
      const s = c.eco + c.biz;
      const rev = c.eco * breakdown(f.baseEco).total + c.biz * breakdown(f.baseBiz).total;
      flights++;
      sold += s;
      capTotal += cap;
      revenue += rev;
      buckets[Math.min(4, Math.floor((s / cap) * 5))]++;
      const key = `${f.from}-${f.to}`;
      const r = routeAgg.get(key) ?? { from: f.from, to: f.to, flights: 0, sold: 0, cap: 0, revenue: 0 };
      r.flights++;
      r.sold += s;
      r.cap += cap;
      r.revenue += rev;
      routeAgg.set(key, r);
      const d = daily.get(f.date) ?? { sold: 0, cap: 0, revenue: 0 };
      d.sold += s;
      d.cap += cap;
      d.revenue += rev;
      daily.set(f.date, d);
    }
    const routes = [...routeAgg.values()].map((r) => ({ ...r, load: r.sold / r.cap }));
    const confirmed = db.bookings.filter((b) => b.status === "CONFIRMED");
    return {
      flights,
      cancelled,
      sold,
      revenue,
      avgLoad: capTotal ? sold / capTotal : 0,
      liveBookings: confirmed.length,
      liveRevenue: confirmed.reduce((a, b) => a + b.fare.total, 0),
      refunded: db.bookings.reduce((a, b) => a + (b.refund?.amount ?? 0), 0),
      users: db.users.length,
      byRevenue: [...routes].sort((a, b) => b.revenue - a.revenue),
      byPopularity: [...routes].sort((a, b) => b.sold - a.sold),
      buckets,
      daily: DATES.slice(0, 14).map((date) => ({ date, ...(daily.get(date) ?? { sold: 0, cap: 1, revenue: 0 }) })),
    };
  },

  async adminFlights(token: string | null) {
    await sleep(300);
    requireAdmin(authed(token));
    sweep();
    const live = liveCounts();
    return allFlights().map((f) => {
      const c = counts(f, live);
      const cap = CAPACITY.ECONOMY + CAPACITY.BUSINESS;
      return {
        ...f,
        sold: c.eco + c.biz,
        load: (c.eco + c.biz) / cap,
        revenue: c.eco * breakdown(f.baseEco).total + c.biz * breakdown(f.baseBiz).total,
      };
    });
  },

  async adminBookings(token: string | null) {
    await sleep(300);
    requireAdmin(authed(token));
    sweep();
    return clone(db.bookings)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((b) => ({ ...b, userEmail: db.users.find((u) => u.id === b.userId)?.email ?? "—" }));
  },

  async adminSaveFlight(
    token: string | null,
    input: {
      id?: string;
      from: string;
      to: string;
      date: string;
      time: string;
      airline: string;
      baseEco: number;
      baseBiz: number;
      gate: string;
      duration: number;
      stops: number;
    }
  ) {
    await sleep(500);
    requireAdmin(authed(token));
    if (input.from === input.to) throw new ApiError(422, "Origin and destination must differ.");
    if (!AIRPORT_MAP.has(input.from) || !AIRPORT_MAP.has(input.to)) throw new ApiError(422, "Unknown airport.");
    if (!(input.baseEco >= 500) || !(input.baseBiz >= input.baseEco)) throw new ApiError(422, "Business fare must be ≥ economy fare and economy ≥ ₹500.");
    if (!(input.duration >= 30)) throw new ApiError(422, "Duration must be at least 30 minutes.");
    const [hh, mm] = input.time.split(":").map(Number);
    const day = parseISODate(input.date);
    const dep = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hh, mm).getTime();
    const patch: Partial<Flight> = {
      airline: input.airline,
      baseEco: Math.round(input.baseEco),
      baseBiz: Math.round(input.baseBiz),
      gate: input.gate.toUpperCase() || "A1",
      duration: input.duration,
      stops: input.stops,
      dep,
      arr: dep + input.duration * 60000,
      date: toISODate(new Date(dep)),
    };
    if (input.id) {
      const f = getFlight(input.id);
      if (!f) throw new ApiError(404, "Flight not found.");
      db.overrides[input.id] = { ...db.overrides[input.id], ...patch };
      const nf = getFlight(input.id)!;
      db.bookings.forEach((b) => {
        if (b.flightId === input.id && (b.status === "CONFIRMED" || b.status === "PENDING")) b.flight = clone(nf);
      });
    } else {
      const id = "CF-" + uid(6).toUpperCase();
      const code = input.airline;
      db.custom.push({
        id,
        flightNo: `${code}${100 + Math.floor(Math.random() * 890)}`,
        from: input.from,
        to: input.to,
        terminal: "T1",
        aircraft: "Airbus A320neo",
        status: "SCHEDULED",
        custom: true,
        ...(patch as Required<Pick<Flight, "airline" | "baseEco" | "baseBiz" | "gate" | "duration" | "stops" | "dep" | "arr" | "date">>),
      });
    }
    persist();
    return true;
  },

  async adminCancelFlight(token: string | null, flightId: string) {
    await sleep(700);
    requireAdmin(authed(token));
    const f = getFlight(flightId);
    if (!f) throw new ApiError(404, "Flight not found.");
    db.overrides[flightId] = { ...db.overrides[flightId], status: "CANCELLED" };
    let n = 0;
    db.bookings.forEach((b) => {
      if (b.flightId !== flightId) return;
      b.flight = { ...b.flight, status: "CANCELLED" };
      if (b.status === "CONFIRMED") {
        doCancel(b, 100, "Flight cancelled by airline — full refund.");
        n++;
      } else if (b.status === "PENDING") {
        releaseSeats(b);
        b.status = "CANCELLED";
        b.cancelledAt = Date.now();
        b.cancelReason = "Flight cancelled by airline.";
      }
    });
    persist();
    return { cancelledBookings: n };
  },

  async adminRestoreFlight(token: string | null, flightId: string) {
    await sleep(400);
    requireAdmin(authed(token));
    db.overrides[flightId] = { ...db.overrides[flightId], status: "SCHEDULED" };
    persist();
    return true;
  },
};

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
