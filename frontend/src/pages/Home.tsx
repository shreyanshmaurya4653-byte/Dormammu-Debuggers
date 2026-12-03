import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight, BadgeCheck, CalendarRange, CreditCard, Gauge, LayoutDashboard, LockKeyhole, QrCode, Radar, ScanSearch,
  Armchair, FileCheck2, ListChecks, Ticket, Timer, TrendingDown, Undo2, ShieldCheck, Layers, Sparkles,
} from "lucide-react";
import { SearchForm, defaultDate } from "../components/SearchForm";
import { FareCalendar } from "../components/FareCalendar";
import { CountUp, SectionHead } from "../components/ui";
import { DATASET_STATS, type Cabin } from "../lib/data";
import { cn } from "../utils/cn";

const stars = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 53) % 100,
  y: (i * 37) % 70,
  s: 1 + (i % 3),
  d: (i % 7) * 0.4,
}));

function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-b from-ink-950 via-ink-900 to-ink-800 pb-40 pt-16 sm:pt-20">
      <div className="grid-bg absolute inset-0 -z-10 opacity-60" />
      <div className="absolute -left-32 top-10 -z-10 h-96 w-96 rounded-full bg-jade-500/20 blur-[110px]" />
      <div className="absolute -right-24 top-40 -z-10 h-96 w-96 rounded-full bg-gold-400/15 blur-[110px]" />
      {stars.map((s, i) => (
        <span key={i} className="absolute -z-10 animate-twinkle rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />
      ))}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="absolute -z-10 animate-drift rounded-full bg-white/[0.06] blur-2xl"
          style={{ top: `${18 + i * 22}%`, left: 0, width: 260 + i * 80, height: 60 + i * 14, animationDuration: `${55 + i * 20}s`, animationDelay: `${-i * 18}s` }}
        />
      ))}

      <svg className="absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1200 560" preserveAspectRatio="xMidYMid slice" fill="none">
        <path id="arc" d="M -60 470 C 260 130, 760 40, 1280 290" stroke="rgba(111,202,174,.45)" strokeWidth="1.6" strokeDasharray="3 10" style={{ animation: "dash 2s linear infinite" }} />
        <g>
          <animateMotion dur="16s" repeatCount="indefinite" rotate="auto">
            <mpath href="#arc" />
          </animateMotion>
          <path d="M22 0 L-8 -8 L-13 -8 L-5 0 L-13 8 L-8 8 Z" fill="#fff" />
          <path d="M3 0 L-10 -20 L-14 -20 L-7 0 L-14 20 L-10 20 Z" fill="#cfdee7" />
          <circle cx="-16" cy="0" r="3" fill="#f0cf6a" opacity=".9" />
        </g>
      </svg>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold tracking-wide text-jade-200 backdrop-blur">
            <Sparkles size={13} className="text-gold-300" /> FLIGHT SEARCH · BOOKING · CHECK-IN
          </div>
          <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight text-white sm:text-6xl">
            Search, book and board —<br />
            <span className="text-gradient">without ever selling a seat twice.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-200">
            Compare airlines, pick your exact seat on a live map, pay through a verified sandbox gateway and carry a QR boarding pass — one connected passenger journey from discovery to a confirmed PNR.
          </p>
        </motion.div>
      </div>
    </section>
  );
}

function Stats() {
  const items = [
    { n: DATASET_STATS.airports, l: "Airports", pad: 2 },
    { n: DATASET_STATS.routes, l: "Routes", pad: 2 },
    { n: DATASET_STATS.airlines, l: "Airlines", pad: 2 },
    { n: DATASET_STATS.days, l: "Days of schedule", pad: 2 },
    { n: DATASET_STATS.flights, l: "Flight instances", pad: 0 },
  ];
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-3xl bg-ink-900 text-white shadow-2xl shadow-ink-900/25 md:grid-cols-5">
      {items.map((it, i) => (
        <motion.div
          key={it.l}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.08 }}
          className={cn("relative px-6 py-7 text-center", i < 4 && "md:border-r md:border-white/10", i === 4 && "col-span-2 md:col-span-1")}
        >
          <div className="font-display text-4xl font-extrabold tracking-tight text-white">
            <CountUp to={it.n} pad={it.pad} suffix={i === 4 ? "+" : ""} />
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-jade-300">{it.l}</div>
        </motion.div>
      ))}
    </div>
  );
}

const STEPS = [
  { t: "Search", s: "Route • date • class", i: <ScanSearch size={20} /> },
  { t: "Compare", s: "Filters • sort • fare", i: <Layers size={20} /> },
  { t: "Select", s: "Seat map • cabin", i: <Armchair size={20} /> },
  { t: "Book", s: "Passenger details", i: <ListChecks size={20} /> },
  { t: "Pay", s: "Sandbox checkout", i: <CreditCard size={20} /> },
  { t: "Verify", s: "Server checks payment", i: <ShieldCheck size={20} /> },
  { t: "Receive", s: "PNR • e-ticket", i: <FileCheck2 size={20} /> },
  { t: "Manage", s: "My Trips • cancellation", i: <Ticket size={20} /> },
];

function Journey() {
  return (
    <section className="relative overflow-hidden bg-ink-950 py-24">
      <div className="grid-bg absolute inset-0 opacity-30" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHead light eyebrow="How SkyBook works" title="Eight steps. One connected passenger journey." sub="From the first search to managing your trip — every step is wired to the same transactional seat inventory and verified payment state." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.div
              key={s.t}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ delay: (i % 4) * 0.08 + Math.floor(i / 4) * 0.12 }}
              whileHover={{ y: -6 }}
              className={cn(
                "group relative overflow-hidden rounded-2xl border p-6 transition",
                i === 7 ? "border-jade-400/50 bg-gradient-to-br from-jade-700 to-jade-800" : "border-white/10 bg-white/[0.04] hover:border-jade-400/40 hover:bg-white/[0.07]"
              )}
            >
              <div className="absolute -right-3 -top-5 font-display text-7xl font-extrabold text-white/[0.05] transition group-hover:text-white/10">{String(i + 1).padStart(2, "0")}</div>
              <div className={cn("mb-5 flex h-11 w-11 items-center justify-center rounded-xl", i === 7 ? "bg-white/20 text-white" : "bg-jade-500/15 text-jade-300")}>{s.i}</div>
              <div className="text-xs font-bold tracking-[0.2em] text-gold-300">{String(i + 1).padStart(2, "0")}</div>
              <div className="mt-1 font-display text-xl font-bold uppercase tracking-wide text-white">{s.t}</div>
              <div className="mt-1 text-sm text-ink-200">{s.s}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

const POPULAR_ROUTES = [
  { a: "DEL", b: "BOM", label: "New Delhi to Mumbai" },
  { a: "BOM", b: "DEL", label: "Mumbai to New Delhi" },
  { a: "DEL", b: "BLR", label: "New Delhi to Bengaluru" },
  { a: "BLR", b: "DEL", label: "Bengaluru to New Delhi" },
  { a: "BOM", b: "BLR", label: "Mumbai to Bengaluru" },
  { a: "DEL", b: "HYD", label: "New Delhi to Hyderabad" },
  { a: "DEL", b: "CCU", label: "New Delhi to Kolkata" },
  { a: "BOM", b: "MAA", label: "Mumbai to Chennai" },
];

function PopularRoutes() {
  const nav = useNavigate();
  const targetDate = defaultDate();
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <SectionHead eyebrow="Popular routes" title="Where is everyone flying?" sub="Tap any route to search live flights from our Neon PostgreSQL schedule." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {POPULAR_ROUTES.map((r, i) => (
          <motion.button
            key={r.a + r.b}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: (i % 4) * 0.07 }}
            whileHover={{ y: -6 }}
            onClick={() => nav(`/search?from=${r.a}&to=${r.b}&date=${targetDate}&pax=1&cabin=ECONOMY`)}
            className="group relative overflow-hidden rounded-3xl border border-ink-100 bg-white p-6 text-left shadow-sm transition hover:border-jade-300 hover:shadow-xl hover:shadow-jade-700/10"
          >
            <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-jade-100 opacity-0 transition group-hover:opacity-100" />
            <div className="relative flex items-center gap-3 font-display text-3xl font-extrabold text-ink-900">
              {r.a}
              <svg width="38" height="12" viewBox="0 0 38 12" className="text-jade-500"><path d="M0 6h34M30 1l5 5-5 5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
              {r.b}
            </div>
            <div className="relative mt-1 text-sm text-ink-500">{r.label}</div>
            <div className="relative mt-6 flex items-end justify-between">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-ink-400">Live Schedule</div>
                <div className="font-display text-base font-bold text-jade-700">Search flights</div>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-ink-900 text-white transition group-hover:bg-jade-600"><ArrowRight size={18} /></span>
            </div>
          </motion.button>
        ))}
      </div>
    </section>
  );
}

function CalendarSection() {
  const nav = useNavigate();
  const [route, setRoute] = useState(0);
  const [cabin, setCabin] = useState<Cabin>("ECONOMY");
  const picks: [string, string][] = [["DEL", "BOM"], ["BLR", "HYD"], ["BOM", "GOI"], ["DEL", "IXD"]];
  const [a, b] = picks[route];
  return (
    <section className="bg-gradient-to-b from-jade-50 to-ink-50 py-24">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
        <div>
          <SectionHead eyebrow="Fare calendar" title="Find the cheapest day to fly." sub="Every date in the month shows its lowest fare, colour-graded Low, Typical or High against similar flights on that route. Pick a day and jump straight to results." />
          <div className="flex flex-wrap gap-2">
            {picks.map(([x, y], i) => (
              <button key={x + y} onClick={() => setRoute(i)} className={cn("rounded-full border px-4 py-2 text-sm font-semibold transition", route === i ? "border-ink-900 bg-ink-900 text-white" : "border-ink-200 bg-white text-ink-700 hover:border-jade-400")}>
                {x} → {y}
              </button>
            ))}
          </div>
          <div className="mt-3 inline-flex rounded-xl bg-white p-1 ring-1 ring-ink-100">
            {(["ECONOMY", "BUSINESS"] as Cabin[]).map((c) => (
              <button key={c} onClick={() => setCabin(c)} className={cn("rounded-lg px-4 py-2 text-sm font-semibold transition", cabin === c ? "bg-jade-600 text-white" : "text-ink-600")}>
                {c === "ECONOMY" ? "Economy" : "Business"}
              </button>
            ))}
          </div>
          <Link to="/calendar" className="mt-6 flex items-center gap-2 text-sm font-semibold text-jade-700 hover:gap-3">
            Open full fare calendar <ArrowRight size={16} />
          </Link>
        </div>
        <FareCalendar from={a} to={b} cabin={cabin} onPick={(d) => nav(`/search?from=${a}&to=${b}&date=${d}&pax=1&cabin=${cabin}`)} />
      </div>
    </section>
  );
}

function IntegrityTeaser() {
  const cells = [
    ["PASSENGER A", "Selects seat 12A", false],
    ["DATABASE TRANSACTION", "Checks current seat state · Unique flight + seat key", true],
    ["RESERVATION WINS", "Seat 12A reserved", false],
    ["PASSENGER B", "Selects the same seat 12A", false],
    ["SAME INVENTORY ROW", "Finds seat no longer AVAILABLE", true],
    ["SAFE REJECTION", "Receives “Seat unavailable”", false],
    ["REQUEST", "Both arrive at nearly the same time", false],
    ["ATOMIC UPDATE", "Only one conditional update succeeds", true],
    ["RESULT", "One confirmed reservation", false],
  ] as const;
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionHead eyebrow="No double-booking" title="The database — not the browser — is the final authority." sub="A seat on screen is only a view of current inventory. At booking time the server attempts a conditional update from AVAILABLE to reserved on a unique (flight, seat) row. Only the request that updates it continues." />
          <Link to="/how-it-works#lab" className="inline-flex items-center gap-2 rounded-xl bg-ink-900 px-5 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-ink-800">
            <Radar size={17} /> Race two passengers live <ArrowRight size={16} />
          </Link>
        </div>
        <div className="grid grid-cols-3 overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-xl shadow-ink-900/5">
          {cells.map(([h, t, mid], i) => (
            <motion.div
              key={h}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.07 }}
              className={cn("flex flex-col items-center justify-center border-b border-r border-ink-100 p-4 text-center", mid ? "bg-ink-50" : i % 3 === 2 ? "bg-jade-50" : "bg-white", i % 3 === 2 && "border-r-0", i >= 6 && "border-b-0")}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-ink-800">{h}</div>
              <div className="mt-1 text-xs leading-snug text-ink-500">{t}</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

const FEATURES = [
  { i: <TrendingDown size={22} />, t: "Price insight", d: "Every fare is labelled Low, Typical or High versus similar flights on the same route.", c: "from-jade-500 to-jade-700" },
  { i: <CalendarRange size={22} />, t: "Fare calendar", d: "See the cheapest fare for every day of the month in one colour-graded grid.", c: "from-ink-600 to-ink-800" },
  { i: <Timer size={22} />, t: "10-minute seat hold", d: "Your seats are locked while you pay and released automatically if you don’t finish.", c: "from-gold-400 to-gold-600" },
  { i: <LockKeyhole size={22} />, t: "Verified payments only", d: "No booking and no e-ticket until the server verifies the gateway signature.", c: "from-jade-600 to-ink-800" },
  { i: <Undo2 size={22} />, t: "Failed-payment release", d: "A failed or tampered payment frees the seat and creates no booking.", c: "from-rose-500 to-rose-700" },
  { i: <QrCode size={22} />, t: "Web check-in & QR pass", d: "Check in before departure and get a boarding pass with QR, seat and gate.", c: "from-ink-700 to-ink-900" },
  { i: <LayoutDashboard size={22} />, t: "Airline dashboard", d: "Add and edit flights and fares; track load factor, revenue per route and popular routes.", c: "from-gold-500 to-gold-600" },
  { i: <Gauge size={22} />, t: "Live seat inventory", d: "The seat map refreshes live — rivals’ bookings appear instantly and conflicts are caught safely.", c: "from-jade-500 to-jade-800" },
];

function Features() {
  return (
    <section className="bg-ink-50 py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHead eyebrow="Built for confidence" title="Everything a traveller — and an airline — needs." center />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.t}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-30px" }}
              transition={{ delay: (i % 4) * 0.07 }}
              whileHover={{ y: -6, rotate: -0.4 }}
              className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm transition hover:shadow-xl hover:shadow-ink-900/10"
            >
              <div className={cn("mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg", f.c)}>{f.i}</div>
              <div className="font-display text-lg font-bold text-ink-900">{f.t}</div>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">{f.d}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-ink-900 via-ink-800 to-jade-800 p-10 text-white sm:p-16"
      >
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="absolute -right-20 -top-20 h-72 w-72 animate-spin-slow rounded-full border border-dashed border-gold-300/40" />
        <div className="relative max-w-2xl">
          <BadgeCheck className="mb-5 text-gold-300" size={36} />
          <h3 className="font-display text-3xl font-bold sm:text-4xl">Ready for a demo-ready flight booking?</h3>
          <p className="mt-4 text-ink-200">Sign in with the demo passenger or airline-admin account and try the full journey — from search to e-ticket to check-in.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/auth" className="rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-6 py-3.5 text-sm font-bold text-ink-950 shadow-lg transition hover:brightness-105">Sign in to demo</Link>
            <Link to="/how-it-works" className="rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/10">See how it works</Link>
          </div>
        </div>
      </motion.div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <div className="relative z-10 mx-auto -mt-28 max-w-7xl px-4 sm:px-6">
        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.7 }}>
          <SearchForm initial={{ date: defaultDate() }} />
        </motion.div>
        <div className="mt-8">
          <Stats />
        </div>
        <p className="mt-3 text-center text-xs text-ink-400">All airlines, schedules, fares, seat inventory and bookings are sample / simulated.</p>
      </div>
      <PopularRoutes />
      <Journey />
      <CalendarSection />
      <IntegrityTeaser />
      <Features />
      <CTA />
    </>
  );
}
