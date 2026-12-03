import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Database, FlaskConical, KeyRound, Play, RotateCcw, ShieldAlert, ShieldCheck, Timer, Zap } from "lucide-react";
import { Button, CountUp, SectionHead } from "../components/ui";
import { useApp } from "../context/AppContext";
import { DATASET_STATS, SEATS } from "../lib/data";
import { api, errMsg, resetDemoData } from "../lib/server";
import { decodeJWT } from "../lib/auth";
import { cn } from "../utils/cn";

function Arrow({ h = 36 }: { h?: number }) {
  return (
    <div className="flex justify-center" style={{ height: h }}>
      <div className="dashed-flow h-full w-[2px]" />
    </div>
  );
}

function Node({ title, sub, tone = "jade", className }: { title: string; sub?: string; tone?: "jade" | "ink" | "gold" | "sky"; className?: string }) {
  const t = {
    jade: "bg-jade-50 border-jade-300 text-ink-900",
    ink: "bg-ink-900 border-ink-900 text-white",
    gold: "bg-gold-50 border-gold-300 text-ink-900",
    sky: "bg-ink-50 border-ink-200 text-ink-900",
  }[tone];
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} whileHover={{ scale: 1.02 }} className={cn("rounded-2xl border-2 px-5 py-3.5 text-center shadow-sm", t, className)}>
      <div className="font-display text-sm font-extrabold uppercase tracking-wide">{title}</div>
      {sub && <div className={cn("mt-0.5 text-xs", tone === "ink" ? "text-ink-200" : "text-ink-500")}>{sub}</div>}
    </motion.div>
  );
}

function Architecture() {
  return (
    <div className="overflow-hidden rounded-[2rem] bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100 sm:p-10">
      <div className="mb-8 rounded-2xl bg-ink-900 px-6 py-4 text-white">
        <div className="font-display text-lg font-extrabold">SKYBOOK | PROPOSED SYSTEM ARCHITECTURE</div>
        <div className="text-xs text-ink-300">A passenger journey supported by role-aware APIs, transactional seat inventory and verified test payments</div>
      </div>
      <div className="mx-auto max-w-4xl">
        <Node className="mx-auto max-w-sm" title="Passenger / Airline admin" />
        <Arrow />
        <Node className="mx-auto max-w-lg" title="React + Vite + Tailwind" sub="Search • Results • Seat map • My Trips • Admin" />
        <Arrow />
        <Node className="mx-auto max-w-2xl" title="Node.js + Express REST API" sub="JWT authentication • Role checks • Validation • Booking orchestration" />
        <Arrow />
        <div className="relative mx-auto hidden h-[2px] w-[85%] bg-jade-300 sm:block" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <div className="hidden sm:block"><Arrow h={22} /></div>
            <Node tone="sky" title="Flight discovery" sub="Autocomplete • Filters • Sort • Fare comparison" />
            <Arrow h={44} />
          </div>
          <div>
            <div className="hidden sm:block"><Arrow h={22} /></div>
            <Node tone="sky" title="Seat + booking" sub="Seat map • Atomic reservation • Unique seat constraint • PNR" />
            <Arrow h={44} />
          </div>
          <div>
            <div className="hidden sm:block"><Arrow h={22} /></div>
            <Node tone="gold" title="Payment + ticketing" sub="Sandbox order • Server verification • Booking confirmation • PDF ticket" />
            <Arrow h={20} />
            <Node tone="gold" title="Razorpay test mode" sub="Sandbox checkout • Payment response" />
            <Arrow h={20} />
          </div>
        </div>
        <Node tone="ink" title="PostgreSQL + Prisma" sub="Users • Airports • Airlines • Flights • Seats • Bookings • Payments" />
      </div>
      <p className="mt-6 rounded-xl bg-jade-50 px-4 py-3 text-sm text-jade-800">
        <b>In this live demo</b> every layer is faithfully simulated in the browser: a REST-style API with latency, JWT sessions, bcrypt hashing, a transactional seat inventory keyed by (flight, seat), and an HMAC-signed sandbox gateway. The backend verifies the payment before confirming a booking and issuing a PNR / e-ticket.
      </p>
    </div>
  );
}

const STACK = [
  ["Frontend", "React + Vite + Tailwind CSS + React Router", "Responsive, component-based passenger and admin interfaces with fast development feedback.", "Live — this interface"],
  ["Backend", "Node.js + Express", "REST APIs for search, authentication, seat reservation, bookings, payment verification and admin operations.", "Simulated in-browser REST API"],
  ["Database & ORM", "PostgreSQL + Prisma", "Relational integrity, transactions and a unique flight-seat constraint; Prisma simplifies schema and database access.", "Transactional store, unique (flight, seat) key"],
  ["Authentication", "JWT + bcrypt", "Password hashing and role-based protection for Passenger and Admin routes/APIs.", "Real HS256 JWT + bcrypt"],
  ["Payment", "Razorpay Standard Checkout — Test Mode", "Sandbox orders and server-side verification; no real transactions on passenger or airline bookings.", "Sandbox checkout + HMAC-SHA256 verify"],
  ["Ticketing", "PDFKit + qrcode", "Generate a downloadable e-ticket and QR payload for the advanced boarding-pass feature.", "PDF + QR generated client-side"],
  ["Flight data", "Team-prepared synthetic dataset", "Predictable demo data without depending on live airline inventory APIs.", `${DATASET_STATS.flights.toLocaleString("en-IN")} generated flights`],
];

type Log = { who: "A" | "B"; kind: string; msg: string; t: number };

function IntegrityLab() {
  const [seat, setSeat] = useState("12A");
  const [logs, setLogs] = useState<Log[]>([]);
  const [running, setRunning] = useState(false);
  const [res, setRes] = useState<{ A: "WIN" | "LOSE"; B: "WIN" | "LOSE" } | null>(null);
  const [stress, setStress] = useState<null | { seats: number; reqs: number; wins: number; rejects: number; doubles: number; ms: number }>(null);
  const [stressBusy, setStressBusy] = useState(false);
  const t0 = useRef(0);

  const valid = SEATS.some((s) => s.id === seat.toUpperCase());

  const run = async () => {
    if (!valid) return;
    api.resetLab();
    setRes(null);
    setLogs([]);
    setRunning(true);
    t0.current = performance.now();
    const r = await api.raceSeat(seat.toUpperCase(), (who, kind, msg) => setLogs((l) => [...l, { who, kind, msg, t: Math.round(performance.now() - t0.current) }]));
    setRes({ A: r.A, B: r.B });
    setRunning(false);
  };

  const reset = () => {
    api.resetLab();
    setLogs([]);
    setRes(null);
    setStress(null);
  };

  const runStress = async () => {
    setStressBusy(true);
    api.resetLab();
    const start = performance.now();
    const picks = SEATS.slice(0, 60);
    const out = await Promise.all(picks.map((s) => api.raceSeat(s.id, () => {})));
    const wins = out.reduce((a, r) => a + (r.A === "WIN" ? 1 : 0) + (r.B === "WIN" ? 1 : 0), 0);
    const doubles = out.filter((r) => r.A === "WIN" && r.B === "WIN").length;
    setStress({ seats: picks.length, reqs: picks.length * 2, wins, rejects: picks.length * 2 - wins, doubles, ms: Math.round(performance.now() - start) });
    api.resetLab();
    setStressBusy(false);
  };

  const winner = res ? (res.A === "WIN" ? "A" : "B") : null;
  const loser = winner === "A" ? "B" : "A";
  const has = (f: (l: Log) => boolean) => logs.some(f);
  const lit = {
    a: has((l) => l.who === "A"),
    b: has((l) => l.who === "B"),
    both: has((l) => l.who === "A") && has((l) => l.who === "B"),
    tx: has((l) => l.kind === "begin"),
    win: has((l) => l.kind === "win"),
    lose: has((l) => l.kind === "lose"),
    row: has((l) => l.kind === "check"),
    atomic: has((l) => l.kind === "win") && has((l) => l.kind === "lose"),
    result: !!res,
  };
  const s = seat.toUpperCase();
  const cells: { h: string; t: string; on: boolean; tone: "plain" | "mid" | "good" | "bad" }[] = [
    { h: "Passenger A", t: `Selects seat ${s}`, on: lit.a, tone: "plain" },
    { h: "Database transaction", t: "Checks current seat state · unique flight + seat key", on: lit.tx, tone: "mid" },
    { h: "Reservation wins", t: winner ? `Seat ${s} reserved for Passenger ${winner}` : `Seat ${s} reserved`, on: lit.win, tone: "good" },
    { h: "Passenger B", t: `Selects the same seat ${s}`, on: lit.b, tone: "plain" },
    { h: "Same inventory row", t: "Finds seat no longer AVAILABLE", on: lit.row && lit.lose, tone: "mid" },
    { h: "Safe rejection", t: winner ? `Passenger ${loser} receives “Seat unavailable”` : "Receives “Seat unavailable”", on: lit.lose, tone: "bad" },
    { h: "Request", t: "Both arrive at nearly the same time", on: lit.both, tone: "plain" },
    { h: "Atomic update", t: "Only one conditional update succeeds", on: lit.atomic, tone: "mid" },
    { h: "Result", t: "One confirmed reservation", on: lit.result, tone: "good" },
  ];
  const tone = { plain: "bg-white", mid: "bg-ink-50", good: "bg-jade-50", bad: "bg-rose-50" };
  const onTone = { plain: "bg-ink-900 text-white", mid: "bg-ink-800 text-white", good: "bg-jade-600 text-white", bad: "bg-rose-600 text-white" };

  return (
    <div className="overflow-hidden rounded-[2rem] bg-white shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
      <div className="grid lg:grid-cols-[1.2fr_1fr]">
        <div className="p-6 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-400">Seat</span>
              <input value={seat} onChange={(e) => setSeat(e.target.value.toUpperCase().slice(0, 3))} className={cn("h-11 w-24 rounded-xl border bg-white px-3 text-center font-mono text-lg font-bold outline-none focus:ring-4", valid ? "border-ink-200 focus:border-jade-500 focus:ring-jade-500/15" : "border-rose-300 focus:ring-rose-500/15")} />
            </div>
            <Button onClick={run} loading={running} disabled={!valid} icon={<Play size={16} />}>Fire both requests</Button>
            <Button variant="outline" onClick={reset} icon={<RotateCcw size={15} />}>Reset</Button>
          </div>
          <div className="grid grid-cols-3 overflow-hidden rounded-2xl ring-1 ring-ink-100">
            {cells.map((c, i) => (
              <motion.div key={i} animate={{ scale: c.on ? [1, 1.04, 1] : 1 }} transition={{ duration: 0.4 }} className={cn("flex min-h-[92px] flex-col items-center justify-center border-b border-r border-ink-100 p-3 text-center transition-colors duration-500", c.on ? onTone[c.tone] : tone[c.tone], i % 3 === 2 && "border-r-0", i >= 6 && "border-b-0")}>
                <div className={cn("text-[10px] font-bold uppercase tracking-wider", c.on ? "text-white" : "text-ink-800")}>{c.h}</div>
                <div className={cn("mt-1 text-[11px] leading-snug", c.on ? "text-white/85" : "text-ink-500")}>{c.t}</div>
              </motion.div>
            ))}
          </div>
          <AnimatePresence>
            {res && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-4 flex items-center gap-3 rounded-2xl bg-jade-50 p-4 text-sm text-jade-900">
                <ShieldCheck className="shrink-0 text-jade-600" />
                <span>Passenger <b>{winner}</b> won seat <b>{s}</b>. Passenger <b>{loser}</b> was rejected safely. <b>Exactly one</b> confirmed reservation — the double booking was impossible.</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-6 rounded-2xl border border-dashed border-ink-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 font-display font-bold"><Zap size={17} className="text-gold-500" /> Stress test</div>
                <div className="text-xs text-ink-500">60 seats × 2 simultaneous passengers = 120 concurrent requests</div>
              </div>
              <Button variant="dark" size="sm" onClick={runStress} loading={stressBusy}>Run stress test</Button>
            </div>
            {stress && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[["Requests", stress.reqs], ["Reservations", stress.wins], ["Safe rejections", stress.rejects], ["Double bookings", stress.doubles]].map(([l, v]) => (
                  <div key={l} className={cn("rounded-xl p-3 text-center", l === "Double bookings" ? "bg-jade-600 text-white" : "bg-ink-50")}>
                    <div className="font-display text-2xl font-extrabold">{v}</div>
                    <div className={cn("text-[10px] font-bold uppercase tracking-wider", l === "Double bookings" ? "text-jade-100" : "text-ink-400")}>{l}</div>
                  </div>
                ))}
                <div className="col-span-full text-center text-xs text-ink-400">Completed in {stress.ms} ms</div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-ink-950 p-6 font-mono text-xs text-ink-200 sm:p-8">
          <div className="mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-jade-300"><Database size={14} /> Transaction log</div>
          <div className="scroll-thin max-h-[480px] min-h-[260px] space-y-2.5 overflow-y-auto">
            {logs.length === 0 && <div className="text-ink-500">// press “Fire both requests” — two passengers will reserve the same seat at nearly the same time.</div>}
            {logs.map((l, i) => (
              <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="leading-relaxed">
                <span className="text-ink-500">+{String(l.t).padStart(3, "0")}ms </span>
                <span className={cn("rounded px-1.5 py-0.5 font-bold", l.who === "A" ? "bg-jade-500/20 text-jade-300" : "bg-gold-400/20 text-gold-300")}>PASSENGER {l.who}</span>{" "}
                <span className={l.kind === "win" ? "text-jade-300" : l.kind === "lose" ? "text-rose-400" : "text-ink-200"}>{l.msg}</span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Inspector() {
  const { token, user, toast } = useApp();
  const [out, setOut] = useState<{ ok: boolean; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const decoded = useMemo(() => (token ? decodeJWT(token) : null), [token]);

  const probe = async () => {
    setBusy(true);
    setOut(null);
    try {
      const s = await api.adminStats(token);
      setOut({ ok: true, msg: `200 OK — admin API returned stats for ${s.flights.toLocaleString("en-IN")} flights.` });
    } catch (e) {
      setOut({ ok: false, msg: errMsg(e) });
    }
    setBusy(false);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-3xl bg-ink-950 p-6 font-mono text-xs text-ink-200 shadow-xl">
        <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-gold-300"><KeyRound size={14} /> Session · JWT (HS256)</div>
        {decoded ? (
          <pre className="scroll-thin overflow-x-auto whitespace-pre-wrap break-all leading-relaxed text-jade-200">{JSON.stringify(decoded, null, 2)}</pre>
        ) : (
          <div className="text-ink-400">// sign in to inspect your signed token claims (sub, role, exp)</div>
        )}
      </div>
      <div className="rounded-3xl bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
        <div className="mb-1 flex items-center gap-2 font-display text-lg font-bold"><ShieldAlert size={19} className="text-rose-500" /> Role-based access check</div>
        <p className="text-sm text-ink-500">Passengers cannot access admin pages or APIs. Call the protected admin endpoint as <b>{user ? `${user.name} (${user.role})` : "an anonymous visitor"}</b>.</p>
        <Button className="mt-4" onClick={probe} loading={busy} icon={<ArrowRight size={16} />}>GET /api/admin/stats</Button>
        <AnimatePresence>
          {out && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn("mt-4 rounded-xl p-4 font-mono text-xs font-semibold", out.ok ? "bg-jade-50 text-jade-800" : "bg-rose-50 text-rose-700")}>
              {out.msg}
            </motion.div>
          )}
        </AnimatePresence>
        <div className="mt-6 border-t border-ink-100 pt-5">
          <div className="text-xs font-bold uppercase tracking-wider text-ink-400">Demo data</div>
          <Button variant="outline" size="sm" className="mt-2" onClick={() => { if (confirm("Reset all demo data (bookings, accounts, sessions)?")) { resetDemoData(); toast("success", "Demo data reset"); setTimeout(() => (window.location.hash = "#/"), 300); setTimeout(() => window.location.reload(), 500); } }} icon={<RotateCcw size={14} />}>Reset demo data</Button>
        </div>
      </div>
    </div>
  );
}

export default function UnderHood() {
  const loc = useLocation();
  useEffect(() => {
    if (loc.hash === "#lab") setTimeout(() => document.getElementById("lab")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
  }, [loc.hash]);

  const stats = [
    { n: DATASET_STATS.airports, l: "Airports" },
    { n: DATASET_STATS.routes, l: "Routes (both ways)" },
    { n: DATASET_STATS.airlines, l: "Airlines" },
    { n: DATASET_STATS.days, l: "Days" },
    { n: DATASET_STATS.flights, l: "Flight instances" },
  ];

  return (
    <div className="bg-ink-50 pb-24">
      <div className="relative overflow-hidden bg-gradient-to-br from-ink-950 via-ink-900 to-jade-900 py-20 text-white">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">Technology & system design</div>
          <h1 className="mt-3 max-w-3xl font-display text-4xl font-extrabold leading-tight sm:text-5xl">A transactional backend connects discovery, seat inventory, sandbox payment and ticketing.</h1>
          <p className="mt-4 max-w-2xl text-ink-200">Everything on this page is interactive and runs against the same engine that powers the passenger journey.</p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-24 px-4 pt-14 sm:px-6">
        <section>
          <SectionHead eyebrow="Flight dataset" title="A repeatable, team-prepared dataset." sub={`Every route flies both directions with 3–5 flights per day for ${DATASET_STATS.days} days. Departure times, stops, cabin inventory, base fares and taxes all vary. All airlines, schedules, fares, seat inventory and bookings are sample / simulated.`} />
          <div className="grid grid-cols-2 overflow-hidden rounded-3xl bg-ink-900 text-white shadow-xl md:grid-cols-5">
            {stats.map((s, i) => (
              <div key={s.l} className={cn("px-6 py-7 text-center", i < 4 && "md:border-r md:border-white/10", i === 4 && "col-span-2 md:col-span-1")}>
                <div className="font-display text-4xl font-extrabold"><CountUp to={s.n} pad={i === 4 ? 0 : 2} /></div>
                <div className="mt-1 text-[11px] font-bold uppercase tracking-[0.18em] text-jade-300">{s.l}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionHead eyebrow="System architecture" title="From passenger input to a confirmed booking." />
          <Architecture />
        </section>

        <section>
          <SectionHead eyebrow="Tech stack / model approach" title="Chosen for fast implementation and reliable booking state." />
          <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead><tr className="bg-jade-700 text-xs font-bold uppercase tracking-wider text-white">{["Layer", "Technology", "Why it is used", "In this demo"].map((h) => <th key={h} className="px-5 py-4">{h}</th>)}</tr></thead>
                <tbody>
                  {STACK.map((r, i) => (
                    <motion.tr key={r[0]} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.05 }} className="border-t border-ink-100 align-top hover:bg-jade-50/50">
                      <td className="px-5 py-4 font-bold text-ink-900">{r[0]}</td>
                      <td className="px-5 py-4 font-medium text-ink-700">{r[1]}</td>
                      <td className="px-5 py-4 text-ink-500">{r[2]}</td>
                      <td className="px-5 py-4"><span className="rounded-full bg-jade-100 px-2.5 py-1 text-xs font-bold text-jade-800">{r[3]}</span></td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section>
          <SectionHead eyebrow="Payment verification & booking states" title="A checkout success screen is not booking confirmation." />
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-3xl border-l-4 border-jade-600 bg-jade-50 p-6">
              <div className="mb-4 flex items-center gap-2 font-display font-bold uppercase tracking-wide text-jade-800"><ShieldCheck size={18} /> Success path</div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                {["Server calculates fare", "Creates sandbox order", "Passenger completes checkout", "Backend verifies signature", "Booking CONFIRMED", "PNR + e-ticket issued"].map((t, i, a) => (
                  <span key={t} className="flex items-center gap-2"><span className="rounded-lg bg-white px-3 py-2 text-jade-900 shadow-sm">{t}</span>{i < a.length - 1 && <ArrowRight size={14} className="text-jade-500" />}</span>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border-l-4 border-gold-500 bg-gold-50 p-6">
              <div className="mb-4 flex items-center gap-2 font-display font-bold uppercase tracking-wide text-gold-600"><Timer size={18} /> Failure / expiry path</div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                {["Payment fails or 10-minute hold expires", "Booking is not confirmed", "Reserved seat is released", "Passenger retries with updated availability"].map((t, i, a) => (
                  <span key={t} className="flex items-center gap-2"><span className="rounded-lg bg-white px-3 py-2 text-ink-800 shadow-sm">{t}</span>{i < a.length - 1 && <ArrowRight size={14} className="text-gold-500" />}</span>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border-l-4 border-ink-700 bg-ink-100 p-6 lg:col-span-2">
              <div className="font-display font-bold uppercase tracking-wide text-ink-800">The non-negotiable rule</div>
              <p className="mt-2 text-ink-600">No booking is confirmed and no e-ticket is issued until the server verifies the payment with the test gateway. All transactions remain in sandbox mode.</p>
            </div>
          </div>

          <div className="mt-8 rounded-3xl bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100 sm:p-8">
            <div className="mb-5 font-display text-lg font-bold">Seat inventory lifecycle (one row per flight_id + seat_number)</div>
            <div className="flex flex-wrap items-center gap-3">
              {[
                ["AVAILABLE", "bg-white text-jade-700 border-jade-300"],
                ["HELD · 10 min", "bg-gold-100 text-gold-600 border-gold-300"],
                ["BOOKED", "bg-jade-600 text-white border-jade-700"],
              ].map(([t, c], i, a) => (
                <span key={t} className="flex items-center gap-3">
                  <motion.span whileHover={{ scale: 1.06 }} className={cn("rounded-xl border-2 px-5 py-3 font-mono text-sm font-bold", c)}>{t}</motion.span>
                  {i < a.length - 1 && <span className="flex flex-col items-center text-[10px] font-bold text-ink-400"><ArrowRight size={18} />{i === 0 ? "atomic reserve" : "payment verified"}</span>}
                </span>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-500"><RotateCcw size={14} className="text-gold-500" /> HELD → AVAILABLE when payment fails, the passenger releases it, or the hold expires.  ·  BOOKED → AVAILABLE when a confirmed booking is cancelled.</div>
            <div className="mt-6 grid gap-3 sm:grid-cols-5">
              {["PENDING", "CONFIRMED", "FAILED", "EXPIRED", "CANCELLED"].map((s) => (
                <div key={s} className="rounded-xl bg-ink-50 px-4 py-3 text-center text-xs font-bold tracking-wider text-ink-700">{s}</div>
              ))}
            </div>
          </div>
        </section>

        <section id="lab" className="scroll-mt-24">
          <SectionHead eyebrow="No double-booking design" title="The database, not the browser, is the final authority." sub="A seat shown as available is only a view of current inventory. At booking time the backend attempts the reservation against the latest state with a conditional update from AVAILABLE to reserved. Race two passengers for the same seat and watch exactly one win." />
          <IntegrityLab />
        </section>

        <section>
          <SectionHead eyebrow="Authentication & roles" title="JWT sessions and role-protected APIs." sub="Passengers and airline admins sign in with bcrypt-hashed credentials. Admin pages and APIs reject passenger tokens with 403 Forbidden." />
          <Inspector />
        </section>

        <div className="flex items-center justify-center gap-2 text-sm font-semibold text-ink-400"><FlaskConical size={16} /> Sandbox environment · all data simulated</div>
      </div>
    </div>
  );
}
