import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Ban, BarChart3, ChevronLeft, ChevronRight, DollarSign, Edit3, Gauge, Landmark, LayoutDashboard, Plane, PlaneTakeoff, Plus, RotateCcw, Search,
  Ticket, TrendingUp, Users,
} from "lucide-react";
import { AirlineLogo, AnimatedNumber, Button, Field, Modal, Skeleton, StatusChip, inputCls } from "../components/ui";
import { useApp } from "../context/AppContext";
import { AIRLINES, AIRLINE_MAP, AIRPORTS, DATES, MAX_DATE, MIN_DATE } from "../lib/data";
import { api, errMsg, subscribe, type Booking } from "../lib/server";
import { fmtDate, fmtDateTime, fmtTime, inr } from "../lib/format";
import { cn } from "../utils/cn";

type Stats = Awaited<ReturnType<typeof api.adminStats>>;
type FlightRow = Awaited<ReturnType<typeof api.adminFlights>>[number];
type BookingRow = Booking & { userEmail: string };
type Tab = "OVERVIEW" | "FLIGHTS" | "BOOKINGS";

const compact = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : inr(n));

function Kpi({ icon, label, value, format, tone, sub, i }: { icon: React.ReactNode; label: string; value: number; format: (n: number) => string; tone: string; sub?: string; i: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ y: -4 }} className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-ink-100 transition hover:shadow-xl hover:shadow-ink-900/8">
      <div className={cn("mb-4 flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-lg", tone)}>{icon}</div>
      <div className="text-xs font-bold uppercase tracking-wider text-ink-400">{label}</div>
      <div className="font-display text-2xl font-extrabold text-ink-900"><AnimatedNumber value={value} format={format} /></div>
      {sub && <div className="mt-0.5 text-xs text-ink-400">{sub}</div>}
    </motion.div>
  );
}

function Trend({ data }: { data: Stats["daily"] }) {
  const W = 700;
  const H = 220;
  const pad = 28;
  const maxRev = Math.max(...data.map((d) => d.revenue), 1);
  const x = (i: number) => pad + (i * (W - pad * 2)) / (data.length - 1);
  const yr = (v: number) => H - pad - (v / maxRev) * (H - pad * 2);
  const yl = (v: number) => H - pad - v * (H - pad * 2);
  const revPath = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${yr(d.revenue)}`).join(" ");
  const loadPath = data.map((d, i) => `${i ? "L" : "M"}${x(i)},${yl(d.sold / d.cap)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      <defs>
        <linearGradient id="rev" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#1b9677" stopOpacity=".35" /><stop offset="100%" stopColor="#1b9677" stopOpacity="0" /></linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1={pad} x2={W - pad} y1={H - pad - t * (H - pad * 2)} y2={H - pad - t * (H - pad * 2)} stroke="#e6eef3" strokeDasharray="3 4" />)}
      <motion.path d={`${revPath} L${x(data.length - 1)},${H - pad} L${x(0)},${H - pad} Z`} fill="url(#rev)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
      <motion.path d={revPath} fill="none" stroke="#1b9677" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4 }} />
      <motion.path d={loadPath} fill="none" stroke="#d9a12a" strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.3 }} />
      {data.map((d, i) => (
        <g key={d.date}>
          <circle cx={x(i)} cy={yr(d.revenue)} r="4" fill="#fff" stroke="#1b9677" strokeWidth="2.5" />
          {(i % 2 === 0 || data.length < 8) && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#7fa3b9" fontWeight="600">{d.date.slice(8)}/{d.date.slice(5, 7)}</text>}
        </g>
      ))}
    </svg>
  );
}

function FlightForm({ open, onClose, editing, onSaved }: { open: boolean; onClose: () => void; editing: FlightRow | null; onSaved: () => void }) {
  const { token, toast } = useApp();
  const blank = { from: "DEL", to: "BOM", date: DATES[5], time: "10:30", airline: "AV", baseEco: "4800", baseBiz: "12500", gate: "B7", duration: "130", stops: "0" };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!open) return;
    setErr("");
    if (editing) {
      setF({
        from: editing.from, to: editing.to, date: editing.date, time: fmtTime(editing.dep), airline: editing.airline,
        baseEco: String(editing.baseEco), baseBiz: String(editing.baseBiz), gate: editing.gate, duration: String(editing.duration), stops: String(editing.stops),
      });
    } else setF(blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);
  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await api.adminSaveFlight(token, {
        id: editing?.id, from: f.from, to: f.to, date: f.date, time: f.time, airline: f.airline,
        baseEco: Number(f.baseEco), baseBiz: Number(f.baseBiz), gate: f.gate, duration: Number(f.duration), stops: Number(f.stops),
      });
      toast("success", editing ? "Flight updated" : "Flight added", editing ? "Fares and schedule saved." : `${f.from} → ${f.to} is now on sale.`);
      onSaved();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    }
    setBusy(false);
  };
  const sel = inputCls + " appearance-none";
  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl">
      <div className="p-7">
        <div className="mb-1 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-jade-50 text-jade-700">{editing ? <Edit3 size={20} /> : <Plus size={20} />}</div>
          <div>
            <h3 className="font-display text-xl font-extrabold">{editing ? `Edit ${editing.flightNo}` : "Add a flight"}</h3>
            <p className="text-sm text-ink-500">{editing ? "Update fares, departure time, gate and duration." : "Publish a new flight with fares — passengers can book it immediately."}</p>
          </div>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="From"><select disabled={!!editing} className={sel} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>{AIRPORTS.map((a) => <option key={a.code} value={a.code}>{a.city} ({a.code})</option>)}</select></Field>
          <Field label="To"><select disabled={!!editing} className={sel} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>{AIRPORTS.map((a) => <option key={a.code} value={a.code}>{a.city} ({a.code})</option>)}</select></Field>
          <Field label="Date"><input type="date" disabled={!!editing} min={MIN_DATE} max={MAX_DATE} className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Departure time"><input type="time" className={inputCls} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></Field>
          <Field label="Airline"><select disabled={!!editing} className={sel} value={f.airline} onChange={(e) => setF({ ...f, airline: e.target.value })}>{AIRLINES.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select></Field>
          <Field label="Gate"><input className={inputCls} value={f.gate} onChange={(e) => setF({ ...f, gate: e.target.value })} /></Field>
          <Field label="Economy base fare (₹)"><input inputMode="numeric" className={inputCls} value={f.baseEco} onChange={(e) => setF({ ...f, baseEco: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="Business base fare (₹)"><input inputMode="numeric" className={inputCls} value={f.baseBiz} onChange={(e) => setF({ ...f, baseBiz: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="Duration (minutes)"><input inputMode="numeric" className={inputCls} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value.replace(/\D/g, "") })} /></Field>
          <Field label="Stops"><select className={sel} value={f.stops} onChange={(e) => setF({ ...f, stops: e.target.value })}><option value="0">Non-stop</option><option value="1">1 stop</option></select></Field>
        </div>
        {err && <div className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{err}</div>}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button loading={busy} onClick={save}>{editing ? "Save changes" : "Publish flight"}</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function Admin() {
  const { token, toast, user } = useApp();
  const [tab, setTab] = useState<Tab>("OVERVIEW");
  const [stats, setStats] = useState<Stats | null>(null);
  const [flights, setFlights] = useState<FlightRow[] | null>(null);
  const [bookings, setBookings] = useState<BookingRow[] | null>(null);

  const load = useCallback(() => {
    api.adminStats(token).then(setStats).catch((e) => toast("error", "Admin API error", errMsg(e)));
    api.adminFlights(token).then(setFlights).catch(() => {});
    api.adminBookings(token).then((b) => setBookings(b as BookingRow[])).catch(() => {});
  }, [token, toast]);

  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout>;
    const un = subscribe(() => {
      clearTimeout(t);
      t = setTimeout(load, 400);
    });
    return () => {
      clearTimeout(t);
      un();
    };
  }, [load]);

  /* flights tab state */
  const [fq, setFq] = useState({ from: "", to: "", date: "", airline: "", status: "", q: "" });
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<FlightRow | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [cancelF, setCancelF] = useState<FlightRow | null>(null);
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    if (!flights) return [];
    const q = fq.q.trim().toLowerCase();
    return flights
      .filter((f) => (!fq.from || f.from === fq.from) && (!fq.to || f.to === fq.to) && (!fq.date || f.date === fq.date) && (!fq.airline || f.airline === fq.airline) && (!fq.status || f.status === fq.status) && (!q || f.flightNo.toLowerCase().includes(q)))
      .sort((a, b) => a.dep - b.dep);
  }, [flights, fq]);
  useEffect(() => setPage(0), [fq]);
  const PAGE = 10;
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const pageRows = filtered.slice(page * PAGE, page * PAGE + PAGE);

  /* bookings tab state */
  const [bq, setBq] = useState("");
  const [bs, setBs] = useState("");
  const [cancelB, setCancelB] = useState<BookingRow | null>(null);
  const bRows = useMemo(() => {
    const q = bq.trim().toLowerCase();
    return (bookings ?? []).filter((b) => (!bs || b.status === bs) && (!q || (b.pnr ?? "").toLowerCase().includes(q) || b.userEmail.toLowerCase().includes(q) || b.passengers.some((p) => `${p.firstName} ${p.lastName}`.toLowerCase().includes(q))));
  }, [bookings, bq, bs]);

  const doCancelFlight = async () => {
    if (!cancelF) return;
    setBusy(true);
    try {
      const r = await api.adminCancelFlight(token, cancelF.id);
      toast("success", `${cancelF.flightNo} cancelled`, `${r.cancelledBookings} confirmed booking(s) refunded in full.`);
      setCancelF(null);
      load();
    } catch (e) {
      toast("error", "Failed", errMsg(e));
    }
    setBusy(false);
  };
  const doCancelBooking = async () => {
    if (!cancelB) return;
    setBusy(true);
    try {
      await api.cancelBooking(token, cancelB.id);
      toast("success", `Booking ${cancelB.pnr} cancelled`, "Full refund initiated.");
      setCancelB(null);
      load();
    } catch (e) {
      toast("error", "Failed", errMsg(e));
    }
    setBusy(false);
  };

  const tabs: [Tab, string, React.ReactNode][] = [
    ["OVERVIEW", "Overview", <LayoutDashboard size={17} key="o" />],
    ["FLIGHTS", "Flights & fares", <Plane size={17} key="f" />],
    ["BOOKINGS", "All bookings", <Ticket size={17} key="b" />],
  ];
  const maxRev = stats?.byRevenue[0]?.revenue ?? 1;
  const maxSold = stats?.byPopularity[0]?.sold ?? 1;
  const maxBucket = Math.max(...(stats?.buckets ?? [1]), 1);
  const sel = "h-11 rounded-xl border border-ink-200 bg-white px-3 text-sm font-medium outline-none focus:border-jade-500";

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="relative bg-gradient-to-r from-ink-950 to-ink-800 pb-20 pt-10 text-white">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4 px-4 sm:px-6">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">Airline admin console · role: {user?.role}</div>
            <h1 className="mt-2 font-display text-4xl font-extrabold">Operations dashboard</h1>
            <p className="mt-1 text-ink-200">Manage flights and fares, monitor load factor and revenue, and oversee every booking.</p>
          </div>
          <Button variant="gold" onClick={() => { setEditing(null); setFormOpen(true); }} icon={<Plus size={18} />}>Add flight</Button>
        </div>
      </div>

      <div className="mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
        <div className="scroll-thin relative z-10 mb-6 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-ink-100">
          {tabs.map(([k, l, ic]) => (
            <button key={k} onClick={() => setTab(k)} className={cn("relative whitespace-nowrap rounded-xl px-5 py-3 text-sm font-semibold transition", tab === k ? "text-white" : "text-ink-600 hover:bg-ink-50")}>
              {tab === k && <motion.span layoutId="admin-tab" className="absolute inset-0 rounded-xl bg-ink-900" transition={{ type: "spring", damping: 28, stiffness: 340 }} />}
              <span className="relative z-10 flex items-center gap-2">{ic}{l}</span>
            </button>
          ))}
        </div>

        {tab === "OVERVIEW" && (
          !stats ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Skeleton className="h-36" /><Skeleton className="h-36" /><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
          ) : (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Kpi i={0} icon={<Gauge size={20} />} label="Average load factor" value={stats.avgLoad * 100} format={(n) => `${n.toFixed(1)}%`} tone="bg-gradient-to-br from-jade-500 to-jade-700" sub="% of seats filled across all flights" />
                <Kpi i={1} icon={<DollarSign size={20} />} label="Revenue (sales to date)" value={stats.revenue} format={compact} tone="bg-gradient-to-br from-gold-400 to-gold-600" sub={`${stats.sold.toLocaleString("en-IN")} seats sold`} />
                <Kpi i={2} icon={<Plane size={20} />} label="Active flights" value={stats.flights} format={(n) => Math.round(n).toLocaleString("en-IN")} tone="bg-gradient-to-br from-ink-600 to-ink-800" sub={`${stats.cancelled} cancelled`} />
                <Kpi i={3} icon={<Ticket size={20} />} label="Live bookings (this app)" value={stats.liveBookings} format={(n) => String(Math.round(n))} tone="bg-gradient-to-br from-jade-600 to-ink-800" sub={`${inr(stats.liveRevenue)} · ${inr(stats.refunded)} refunded`} />
              </div>

              <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                  <div className="mb-5 flex items-center gap-2 font-display text-lg font-bold"><BarChart3 size={19} className="text-jade-600" /> Revenue per route</div>
                  <div className="space-y-2.5">
                    {stats.byRevenue.slice(0, 10).map((r, i) => (
                      <div key={r.from + r.to} className="grid grid-cols-[84px_1fr_88px] items-center gap-3 text-sm">
                        <div className="font-mono text-xs font-bold text-ink-700">{r.from} → {r.to}</div>
                        <div className="h-7 overflow-hidden rounded-lg bg-ink-50">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${(r.revenue / maxRev) * 100}%` }} transition={{ delay: i * 0.05, duration: 0.8 }} className="flex h-full items-center justify-end rounded-lg bg-gradient-to-r from-jade-400 to-jade-600 pr-2 text-[10px] font-bold text-white">{Math.round(r.load * 100)}%</motion.div>
                        </div>
                        <div className="text-right text-xs font-bold text-ink-800">{compact(r.revenue)}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 text-[11px] text-ink-400">Bar label = route load factor</div>
                </div>

                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                  <div className="mb-5 flex items-center gap-2 font-display text-lg font-bold"><TrendingUp size={19} className="text-gold-500" /> Popular routes</div>
                  <div className="space-y-3">
                    {stats.byPopularity.slice(0, 6).map((r, i) => (
                      <motion.div key={r.from + r.to} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-3">
                        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg text-sm font-extrabold", i === 0 ? "bg-gold-400 text-ink-950" : i === 1 ? "bg-ink-300 text-ink-900" : i === 2 ? "bg-gold-200 text-gold-600" : "bg-ink-100 text-ink-600")}>{i + 1}</span>
                        <div className="flex-1">
                          <div className="flex justify-between text-sm font-bold"><span>{r.from} → {r.to}</span><span className="text-ink-500">{r.sold.toLocaleString("en-IN")} seats</span></div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink-100"><motion.div initial={{ width: 0 }} animate={{ width: `${(r.sold / maxSold) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.06 }} className="h-full rounded-full bg-gradient-to-r from-gold-300 to-gold-500" /></div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-display text-lg font-bold">Next 14 days · revenue & load</div>
                    <div className="flex gap-4 text-xs font-semibold text-ink-500"><span className="flex items-center gap-1.5"><span className="h-1 w-5 rounded bg-jade-500" />Revenue</span><span className="flex items-center gap-1.5"><span className="h-1 w-5 rounded bg-gold-500" />Load factor</span></div>
                  </div>
                  <Trend data={stats.daily} />
                </div>
                <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                  <div className="mb-5 font-display text-lg font-bold">Load factor distribution</div>
                  <div className="flex h-44 items-end gap-3">
                    {stats.buckets.map((n, i) => (
                      <div key={i} className="flex flex-1 flex-col items-center gap-2">
                        <span className="text-xs font-bold text-ink-700">{n}</span>
                        <motion.div initial={{ height: 0 }} animate={{ height: `${(n / maxBucket) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.08 }} className={cn("w-full rounded-t-xl", i >= 3 ? "bg-gradient-to-t from-jade-600 to-jade-400" : i === 2 ? "bg-gradient-to-t from-gold-500 to-gold-300" : "bg-gradient-to-t from-ink-400 to-ink-200")} />
                        <span className="text-[10px] font-semibold text-ink-400">{i * 20}–{i * 20 + 20}%</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 text-[11px] text-ink-400">Number of flights per load-factor band</div>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-xs text-ink-500 ring-1 ring-ink-100"><Users size={14} /> {stats.users} registered accounts · Revenue and load include simulated historical sales plus live bookings made in this app.</div>
            </div>
          )
        )}

        {tab === "FLIGHTS" && (
          <div className="space-y-4">
            <div className="grid gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-ink-100 sm:grid-cols-3 lg:grid-cols-7">
              <select className={sel} value={fq.from} onChange={(e) => setFq({ ...fq, from: e.target.value })}><option value="">Any origin</option>{AIRPORTS.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.city}</option>)}</select>
              <select className={sel} value={fq.to} onChange={(e) => setFq({ ...fq, to: e.target.value })}><option value="">Any destination</option>{AIRPORTS.map((a) => <option key={a.code} value={a.code}>{a.code} · {a.city}</option>)}</select>
              <input type="date" className={sel} min={MIN_DATE} max={MAX_DATE} value={fq.date} onChange={(e) => setFq({ ...fq, date: e.target.value })} />
              <select className={sel} value={fq.airline} onChange={(e) => setFq({ ...fq, airline: e.target.value })}><option value="">Any airline</option>{AIRLINES.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}</select>
              <select className={sel} value={fq.status} onChange={(e) => setFq({ ...fq, status: e.target.value })}><option value="">Any status</option><option value="SCHEDULED">Scheduled</option><option value="CANCELLED">Cancelled</option></select>
              <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-300" /><input className={cn(sel, "w-full pl-9")} placeholder="Flight no." value={fq.q} onChange={(e) => setFq({ ...fq, q: e.target.value })} /></div>
              <button onClick={() => setFq({ from: "", to: "", date: "", airline: "", status: "", q: "" })} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-ink-200 text-sm font-semibold text-ink-600 hover:border-jade-400"><RotateCcw size={14} /> Reset</button>
            </div>

            <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-100">
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr className="bg-ink-900 text-left text-[11px] font-bold uppercase tracking-wider text-ink-200">
                      {["Flight", "Route", "Departure", "Eco / Biz base", "Load factor", "Status", ""].map((h) => <th key={h} className="px-5 py-3.5">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {!flights && <tr><td colSpan={7} className="p-8"><Skeleton className="h-40" /></td></tr>}
                    {pageRows.map((f) => (
                      <tr key={f.id} className="border-t border-ink-100 transition hover:bg-jade-50/40">
                        <td className="px-5 py-3.5"><div className="flex items-center gap-3"><AirlineLogo code={f.airline} size={34} /><div><div className="font-bold">{f.flightNo}</div><div className="text-xs text-ink-400">{AIRLINE_MAP.get(f.airline)?.name}{f.custom && " · custom"}</div></div></div></td>
                        <td className="px-5 py-3.5 font-mono text-xs font-bold">{f.from} → {f.to}{f.stops > 0 && <span className="ml-1 text-gold-600">·1 stop</span>}</td>
                        <td className="px-5 py-3.5"><div className="font-semibold">{fmtDate(f.dep)}</div><div className="text-xs text-ink-400">{fmtTime(f.dep)} · Gate {f.gate}</div></td>
                        <td className="px-5 py-3.5"><div className="font-semibold">{inr(f.baseEco)}</div><div className="text-xs text-gold-600">{inr(f.baseBiz)}</div></td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-ink-100"><div className={cn("h-full rounded-full", f.load > 0.75 ? "bg-jade-500" : f.load > 0.45 ? "bg-gold-400" : "bg-ink-300")} style={{ width: `${f.load * 100}%` }} /></div><span className="text-xs font-bold">{Math.round(f.load * 100)}%</span></div>
                          <div className="text-[11px] text-ink-400">{f.sold}/166 seats</div>
                        </td>
                        <td className="px-5 py-3.5"><span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", f.status === "CANCELLED" ? "bg-rose-50 text-rose-700" : "bg-jade-100 text-jade-800")}>{f.status}</span></td>
                        <td className="px-5 py-3.5">
                          <div className="flex justify-end gap-1.5">
                            <button onClick={() => { setEditing(f); setFormOpen(true); }} className="flex h-9 items-center gap-1.5 rounded-lg border border-ink-200 px-3 text-xs font-semibold hover:border-jade-400"><Edit3 size={13} /> Edit</button>
                            {f.status === "CANCELLED" ? (
                              <button onClick={async () => { await api.adminRestoreFlight(token, f.id); toast("success", "Flight restored"); load(); }} className="flex h-9 items-center gap-1.5 rounded-lg border border-jade-200 px-3 text-xs font-semibold text-jade-700 hover:bg-jade-50"><RotateCcw size={13} /> Restore</button>
                            ) : (
                              <button onClick={() => setCancelF(f)} className="flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Ban size={13} /> Cancel</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {flights && pageRows.length === 0 && <tr><td colSpan={7} className="p-12 text-center text-ink-400">No flights match these filters.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-ink-100 px-5 py-3 text-sm">
                <span className="text-ink-500">{filtered.length.toLocaleString("en-IN")} flights · page {page + 1} of {pages}</span>
                <div className="flex gap-2">
                  <button disabled={page === 0} onClick={() => setPage(page - 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink-200 disabled:opacity-30"><ChevronLeft size={16} /></button>
                  <button disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-ink-200 disabled:opacity-30"><ChevronRight size={16} /></button>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "BOOKINGS" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-ink-100">
              <div className="relative flex-1 min-w-[220px]"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-300" /><input className={cn(sel, "w-full pl-9")} placeholder="Search PNR, passenger or email" value={bq} onChange={(e) => setBq(e.target.value)} /></div>
              <select className={sel} value={bs} onChange={(e) => setBs(e.target.value)}><option value="">All statuses</option>{["CONFIRMED", "PENDING", "CANCELLED", "FAILED", "EXPIRED"].map((s) => <option key={s}>{s}</option>)}</select>
            </div>
            <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-100">
              <div className="scroll-thin overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead><tr className="bg-ink-900 text-left text-[11px] font-bold uppercase tracking-wider text-ink-200">{["PNR", "Passengers", "Flight", "Seats", "Total", "Status", ""].map((h) => <th key={h} className="px-5 py-3.5">{h}</th>)}</tr></thead>
                  <tbody>
                    {!bookings && <tr><td colSpan={7} className="p-8"><Skeleton className="h-32" /></td></tr>}
                    {bRows.map((b) => (
                      <tr key={b.id} className="border-t border-ink-100 hover:bg-jade-50/40">
                        <td className="px-5 py-3.5 font-mono font-bold tracking-widest">{b.pnr ?? <span className="text-ink-300">—</span>}<div className="font-sans text-[11px] font-normal tracking-normal text-ink-400">{fmtDateTime(b.createdAt)}</div></td>
                        <td className="px-5 py-3.5"><div className="font-semibold">{b.passengers.length ? b.passengers.map((p) => `${p.firstName} ${p.lastName}`).join(", ") : "—"}</div><div className="text-xs text-ink-400">{b.userEmail}</div></td>
                        <td className="px-5 py-3.5"><div className="font-semibold">{b.flight.flightNo} · {b.flight.from} → {b.flight.to}</div><div className="text-xs text-ink-400">{fmtDate(b.flight.dep)} {fmtTime(b.flight.dep)}</div></td>
                        <td className="px-5 py-3.5 font-mono text-xs font-bold">{b.seats.join(", ")}</td>
                        <td className="px-5 py-3.5 font-bold">{inr(b.fare.total)}</td>
                        <td className="px-5 py-3.5"><StatusChip status={b.status} /></td>
                        <td className="px-5 py-3.5 text-right">{b.status === "CONFIRMED" && b.flight.dep > Date.now() && !b.checkedIn && <button onClick={() => setCancelB(b)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50"><Ban size={13} /> Cancel</button>}</td>
                      </tr>
                    ))}
                    {bookings && bRows.length === 0 && <tr><td colSpan={7} className="p-14 text-center text-ink-400"><Landmark className="mx-auto mb-2" /> No bookings yet — book a flight as a passenger and it will appear here.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      <FlightForm open={formOpen} onClose={() => setFormOpen(false)} editing={editing} onSaved={load} />

      <Modal open={!!cancelF} onClose={() => !busy && setCancelF(null)}>
        {cancelF && (
          <div className="p-7">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600"><PlaneTakeoff size={26} /></div>
            <h3 className="font-display text-2xl font-extrabold">Cancel flight {cancelF.flightNo}?</h3>
            <p className="mt-2 text-sm text-ink-500">{cancelF.from} → {cancelF.to} on {fmtDate(cancelF.dep)} at {fmtTime(cancelF.dep)}. The flight is removed from search and every confirmed booking ({(bookings ?? []).filter((b) => b.flightId === cancelF.id && b.status === "CONFIRMED").length}) is cancelled with a 100% refund.</p>
            <div className="mt-6 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setCancelF(null)}>Keep flight</Button><Button variant="danger" className="flex-1" loading={busy} onClick={doCancelFlight}>Cancel flight</Button></div>
          </div>
        )}
      </Modal>
      <Modal open={!!cancelB} onClose={() => !busy && setCancelB(null)}>
        {cancelB && (
          <div className="p-7">
            <h3 className="font-display text-2xl font-extrabold">Cancel booking {cancelB.pnr}?</h3>
            <p className="mt-2 text-sm text-ink-500">Admin cancellation releases seats {cancelB.seats.join(", ")} and refunds {inr(cancelB.fare.total)} in full.</p>
            <div className="mt-6 flex gap-3"><Button variant="outline" className="flex-1" onClick={() => setCancelB(null)}>Keep</Button><Button variant="danger" className="flex-1" loading={busy} onClick={doCancelBooking}>Cancel booking</Button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
