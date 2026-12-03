import { toISODate } from "./format";

export type Cabin = "ECONOMY" | "BUSINESS";

export interface Airport {
  code: string;
  city: string;
  name: string;
  aliases: string[];
}

export const AIRPORTS: Airport[] = [
  { code: "DEL", city: "Delhi", name: "Indira Gandhi International", aliases: ["new delhi", "ncr", "delhi"] },
  { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji Maharaj Intl", aliases: ["bombay"] },
  { code: "BLR", city: "Bengaluru", name: "Kempegowda International", aliases: ["bangalore"] },
  { code: "HYD", city: "Hyderabad", name: "Rajiv Gandhi International", aliases: ["secunderabad"] },
  { code: "MAA", city: "Chennai", name: "Chennai International", aliases: ["madras"] },
  { code: "CCU", city: "Kolkata", name: "Netaji Subhas Chandra Bose Intl", aliases: ["calcutta"] },
  { code: "GOI", city: "Goa", name: "Dabolim / Goa International", aliases: ["panaji", "dabolim"] },
  { code: "AMD", city: "Ahmedabad", name: "Sardar Vallabhbhai Patel Intl", aliases: ["gujarat"] },
  { code: "IXD", city: "Prayagraj", name: "Bamrauli Airport", aliases: ["allahabad", "mnnit"] },
];

export const AIRPORT_MAP = new Map(AIRPORTS.map((a) => [a.code, a]));

export interface Airline {
  code: string;
  name: string;
  color: string;
  factor: number;
}

export const AIRLINES: Airline[] = [
  { code: "AV", name: "Aerovia", color: "#0d9488", factor: 1.0 },
  { code: "NB", name: "Nimbus Air", color: "#6366f1", factor: 0.93 },
  { code: "SE", name: "Skyline Express", color: "#d97706", factor: 1.08 },
  { code: "ZJ", name: "Zenith Jet", color: "#e11d48", factor: 0.86 },
];
export const AIRLINE_MAP = new Map(AIRLINES.map((a) => [a.code, a]));

/** [A, B, base duration minutes, base economy fare, popularity] — each pair flies both directions. */
export const ROUTE_DEFS: [string, string, number, number, number][] = [
  ["DEL", "BOM", 130, 5200, 1.2],
  ["DEL", "BLR", 175, 6100, 1.1],
  ["DEL", "HYD", 150, 5400, 1.0],
  ["DEL", "MAA", 180, 6400, 0.95],
  ["DEL", "CCU", 140, 5000, 1.0],
  ["DEL", "IXD", 80, 3600, 0.75],
  ["BOM", "BLR", 100, 3600, 1.15],
  ["BOM", "HYD", 90, 3200, 0.95],
  ["BOM", "GOI", 65, 2600, 1.1],
  ["BLR", "HYD", 80, 2800, 0.9],
  ["BLR", "MAA", 60, 2400, 0.85],
  ["BOM", "AMD", 70, 2500, 0.8],
];

export const ROUTES_DIRECTIONAL: [string, string][] = ROUTE_DEFS.flatMap(([a, b]) => [
  [a, b] as [string, string],
  [b, a] as [string, string],
]);

export const routeKey = (from: string, to: string) => `${from}-${to}`;

export interface Flight {
  id: string;
  airline: string;
  flightNo: string;
  from: string;
  to: string;
  date: string;
  dep: number;
  arr: number;
  duration: number;
  stops: number;
  via?: string;
  baseEco: number;
  baseBiz: number;
  gate: string;
  terminal: string;
  aircraft: string;
  status: "SCHEDULED" | "CANCELLED";
  custom?: boolean;
}

/* ---------- deterministic randomness ---------- */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function rng(seed: string) {
  let a = hashStr(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- dataset window ---------- */
const now0 = new Date();
export const TODAY = new Date(now0.getFullYear(), now0.getMonth(), now0.getDate());
export const WINDOW_DAYS = 30;
export const DATES: string[] = Array.from({ length: WINDOW_DAYS }, (_, i) => {
  const d = new Date(TODAY);
  d.setDate(d.getDate() + i);
  return toISODate(d);
});
export const MIN_DATE = DATES[0];
export const MAX_DATE = DATES[DATES.length - 1];

const SLOTS: [number, number][] = [
  [5, 45], [6, 30], [7, 15], [8, 40], [9, 55], [11, 20], [12, 45],
  [14, 10], [15, 35], [17, 0], [18, 25], [19, 50], [21, 15], [22, 40],
];
const AIRCRAFT = ["Airbus A320neo", "Boeing 737-800", "Airbus A321neo"];
const HUBS = ["HYD", "BOM", "BLR", "DEL", "AMD"];

export const TAX_RATE = 0.12;
export const AIRPORT_FEE = 450;

export function breakdown(base: number) {
  const gst = Math.round(base * TAX_RATE);
  return { base, gst, fee: AIRPORT_FEE, total: base + gst + AIRPORT_FEE };
}
export type Fare = ReturnType<typeof breakdown>;

function generate(): Flight[] {
  const out: Flight[] = [];
  DATES.forEach((date, dayIdx) => {
    const [y, m, d] = date.split("-").map(Number);
    const weekday = new Date(y, m - 1, d).getDay();
    ROUTE_DEFS.forEach(([a, b, dur, fare]) => {
      [[a, b], [b, a]].forEach(([from, to]) => {
        const r = rng(`${date}-${from}-${to}`);
        const n = 3 + Math.floor(r() * 3);
        const idx = SLOTS.map((_, i) => i);
        for (let i = idx.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [idx[i], idx[j]] = [idx[j], idx[i]];
        }
        const picks = idx.slice(0, n).sort((p, q) => p - q);
        const offset = Math.floor(r() * AIRLINES.length);
        picks.forEach((slotIdx, k) => {
          const [hh, mm] = SLOTS[slotIdx];
          const airline = AIRLINES[(k + offset) % AIRLINES.length];
          const stops = r() < 0.26 ? 1 : 0;
          const viaOpts = HUBS.filter((h) => h !== from && h !== to);
          const via = stops ? viaOpts[Math.floor(r() * viaOpts.length)] : undefined;
          const duration = dur + Math.round((r() - 0.5) * 16) + (stops ? 80 + Math.round(r() * 50) : 0);
          const dep = new Date(y, m - 1, d, hh, mm).getTime();
          const arr = dep + duration * 60000;
          const advance = dayIdx <= 2 ? 1.5 : dayIdx <= 7 ? 1.25 : dayIdx <= 14 ? 1.05 : dayIdx <= 21 ? 0.95 : 0.88;
          const wk = weekday === 5 || weekday === 0 ? 1.1 : weekday === 2 || weekday === 3 ? 0.92 : 1;
          const tod = hh < 6 ? 0.9 : hh >= 7 && hh < 10 ? 1.1 : hh >= 17 && hh < 21 ? 1.12 : 1;
          const noise = 0.9 + r() * 0.22;
          const baseEco = Math.round((fare * advance * wk * tod * noise * airline.factor * (stops ? 0.88 : 1)) / 10) * 10;
          const baseBiz = Math.round((baseEco * (2.3 + r() * 0.6)) / 10) * 10;
          out.push({
            id: `${date}-${from}-${to}-${k}`,
            airline: airline.code,
            flightNo: `${airline.code}${100 + Math.floor(r() * 890)}`,
            from,
            to,
            date,
            dep,
            arr,
            duration,
            stops,
            via,
            baseEco,
            baseBiz,
            gate: `${"ABCD"[Math.floor(r() * 4)]}${1 + Math.floor(r() * 24)}`,
            terminal: `T${1 + Math.floor(r() * 3)}`,
            aircraft: AIRCRAFT[Math.floor(r() * AIRCRAFT.length)],
            status: "SCHEDULED",
          });
        });
      });
    });
  });
  return out;
}

export const BASE_FLIGHTS: Flight[] = generate();

export const DATASET_STATS = {
  airports: AIRPORTS.length,
  routes: ROUTE_DEFS.length,
  airlines: AIRLINES.length,
  days: WINDOW_DAYS,
  flights: BASE_FLIGHTS.length,
};

/* ---------- price insight ---------- */
const statCache = new Map<string, { avg: number; p33: number; p66: number }>();
export function routeStats(from: string, to: string, cabin: Cabin) {
  const key = `${from}-${to}-${cabin}`;
  let s = statCache.get(key);
  if (!s) {
    const arr = BASE_FLIGHTS.filter((f) => f.from === from && f.to === to)
      .map((f) => (cabin === "BUSINESS" ? f.baseBiz : f.baseEco))
      .sort((a, b) => a - b);
    if (!arr.length) s = { avg: 0, p33: 0, p66: 0 };
    else
      s = {
        avg: arr.reduce((x, y) => x + y, 0) / arr.length,
        p33: arr[Math.floor(arr.length * 0.33)],
        p66: arr[Math.floor(arr.length * 0.66)],
      };
    statCache.set(key, s);
  }
  return s;
}

export type InsightLabel = "LOW" | "TYPICAL" | "HIGH";
export interface Insight {
  label: InsightLabel;
  pct: number;
  avg: number;
}
export function priceInsight(from: string, to: string, base: number, cabin: Cabin): Insight {
  const s = routeStats(from, to, cabin);
  const label: InsightLabel = base <= s.p33 ? "LOW" : base >= s.p66 ? "HIGH" : "TYPICAL";
  return { label, pct: s.avg ? Math.round(((base - s.avg) / s.avg) * 100) : 0, avg: Math.round(s.avg) };
}

/* ---------- seat layout ---------- */
export interface SeatDef {
  id: string;
  row: number;
  col: string;
  cabin: Cabin;
  kind: "business" | "standard" | "legroom" | "preferred";
  fee: number;
  window: boolean;
  aisle: boolean;
}

export const BUSINESS_COLS = ["A", "C", "D", "F"];
export const ECONOMY_COLS = ["A", "B", "C", "D", "E", "F"];
export const BUSINESS_ROWS = [1, 2, 3, 4];
export const ECONOMY_ROWS = Array.from({ length: 25 }, (_, i) => i + 6);
export const LEGROOM_ROWS = [14, 15];
export const PREFERRED_ROWS = [6, 7, 8, 9];
export const LEGROOM_FEE = 450;
export const PREFERRED_FEE = 250;

export const SEATS: SeatDef[] = [
  ...BUSINESS_ROWS.flatMap((row) =>
    BUSINESS_COLS.map<SeatDef>((col) => ({
      id: `${row}${col}`,
      row,
      col,
      cabin: "BUSINESS",
      kind: "business",
      fee: 0,
      window: col === "A" || col === "F",
      aisle: col === "C" || col === "D",
    }))
  ),
  ...ECONOMY_ROWS.flatMap((row) =>
    ECONOMY_COLS.map<SeatDef>((col) => {
      const legroom = LEGROOM_ROWS.includes(row);
      const preferred = PREFERRED_ROWS.includes(row);
      return {
        id: `${row}${col}`,
        row,
        col,
        cabin: "ECONOMY",
        kind: legroom ? "legroom" : preferred ? "preferred" : "standard",
        fee: legroom ? LEGROOM_FEE : preferred ? PREFERRED_FEE : 0,
        window: col === "A" || col === "F",
        aisle: col === "C" || col === "D",
      };
    })
  ),
];
export const SEAT_MAP = new Map(SEATS.map((s) => [s.id, s]));
export const CAPACITY = {
  ECONOMY: SEATS.filter((s) => s.cabin === "ECONOMY").length,
  BUSINESS: SEATS.filter((s) => s.cabin === "BUSINESS").length,
};

const baseCache = new Map<string, { set: Set<string>; eco: number; biz: number }>();
/** Simulated historical bookings (the "already sold" seats on every flight). */
export function baseBooked(f: { id: string; from: string; to: string }) {
  let c = baseCache.get(f.id);
  if (c) return c;
  const set = new Set<string>();
  let eco = 0;
  let biz = 0;
  if (!f.id.startsWith("LAB")) {
    const def = ROUTE_DEFS.find(([a, b]) => (a === f.from && b === f.to) || (a === f.to && b === f.from));
    const pop = def ? def[4] : 1;
    const occ = Math.min(0.93, Math.max(0.12, (0.18 + rng(f.id + "occ")() * 0.5) * pop));
    for (const s of SEATS) {
      const h = hashStr(f.id + "|" + s.id) / 4294967296;
      const thr = s.cabin === "BUSINESS" ? occ * 0.65 : occ;
      if (h < thr) {
        set.add(s.id);
        if (s.cabin === "BUSINESS") biz++;
        else eco++;
      }
    }
  }
  c = { set, eco, biz };
  baseCache.set(f.id, c);
  return c;
}

export const timeBucket = (ms: number) => {
  const h = new Date(ms).getHours();
  return h < 6 ? "EARLY" : h < 12 ? "MORNING" : h < 18 ? "AFTERNOON" : "EVENING";
};

export const cityOf = (code: string) => AIRPORT_MAP.get(code)?.city ?? code;

export function searchAirports(q: string): Airport[] {
  const s = q.trim().toLowerCase();
  if (!s) return AIRPORTS;
  const score = (a: Airport) => {
    const city = a.city.toLowerCase();
    const code = a.code.toLowerCase();
    if (code === s) return 0;
    if (city.startsWith(s)) return 1;
    if (a.aliases.some((x) => x.startsWith(s))) return 2;
    if (code.startsWith(s)) return 3;
    if (city.includes(s) || a.name.toLowerCase().includes(s) || a.aliases.some((x) => x.includes(s))) return 4;
    return 99;
  };
  return AIRPORTS.map((a) => [a, score(a)] as const)
    .filter(([, sc]) => sc < 99)
    .sort((x, y) => x[1] - y[1])
    .map(([a]) => a);
}
