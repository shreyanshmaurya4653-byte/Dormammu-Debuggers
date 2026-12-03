import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, Check, Clock, Crown, Lock, Minus, Plus, Radio, Sparkles, Swords, Wand2, X } from "lucide-react";
import { AirlineLogo, AnimatedNumber, Button, Skeleton } from "../components/ui";
import { useApp } from "../context/AppContext";
import {
  AIRLINE_MAP, BUSINESS_COLS, BUSINESS_ROWS, ECONOMY_COLS, ECONOMY_ROWS, LEGROOM_FEE, PREFERRED_FEE, SEAT_MAP,
  breakdown, type Cabin, type SeatDef,
} from "../lib/data";
import { api, errMsg, subscribe, type FlightView, type SeatStatus } from "../lib/server";
import { fmtDate, fmtDur, fmtTime, inr } from "../lib/format";
import { cn } from "../utils/cn";

const PENDING_KEY = "skybook.pendingSeats";

function Seat({ def, status, selected, onClick, pos }: { def: SeatDef; status: SeatStatus; selected: boolean; onClick: () => void; pos: number }) {
  const biz = def.cabin === "BUSINESS";
  const base = "relative flex items-center justify-center border-2 text-[10px] font-bold transition-colors";
  const size = biz ? "h-11 w-12 rounded-t-2xl rounded-b-lg" : "h-9 w-9 rounded-t-xl rounded-b-md";
  let tone = "";
  let content: React.ReactNode = def.col;
  if (selected) {
    tone = "border-jade-700 bg-jade-600 text-white shadow-lg shadow-jade-600/40";
    content = <Check size={biz ? 18 : 15} strokeWidth={3} />;
  } else if (status === "BOOKED") {
    tone = "cursor-not-allowed border-ink-100 bg-ink-100 text-ink-300";
    content = <X size={12} />;
  } else if (status === "HELD") {
    tone = "cursor-not-allowed border-gold-300 bg-gold-100 text-gold-600";
    content = <Clock size={12} />;
  } else if (biz) tone = "border-gold-400 bg-gold-50 text-gold-600 hover:bg-gold-200";
  else if (def.kind === "legroom") tone = "border-ink-500 bg-ink-50 text-ink-700 hover:bg-ink-200";
  else if (def.kind === "preferred") tone = "border-jade-400 bg-jade-50 text-jade-700 hover:bg-jade-200";
  else tone = "border-jade-200 bg-white text-ink-500 hover:border-jade-500 hover:bg-jade-100";
  const label = `${def.id} · ${def.window ? "Window" : def.aisle ? "Aisle" : "Middle"}${def.kind === "legroom" ? " · Extra legroom" : def.kind === "preferred" ? " · Front zone" : ""}${biz ? " · Business" : ""}${def.fee ? ` · +${inr(def.fee)}` : ""}${status !== "AVAILABLE" ? ` · ${status === "BOOKED" ? "Booked" : "Held by another passenger"}` : ""}`;
  return (
    <motion.button
      layout={false}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: selected ? 1.08 : 1 }}
      transition={{ delay: Math.min(pos * 0.004, 0.5), type: "spring", stiffness: 420, damping: 22 }}
      whileHover={status === "AVAILABLE" ? { scale: 1.14, y: -2 } : {}}
      whileTap={status === "AVAILABLE" ? { scale: 0.9 } : {}}
      title={label}
      aria-label={label}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(base, size, tone)}
    >
      {content}
      {!selected && status === "AVAILABLE" && def.kind === "preferred" && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-jade-500" />}
      {!selected && status === "AVAILABLE" && def.kind === "legroom" && <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-ink-700" />}
    </motion.button>
  );
}

function Divider({ children, tone = "ink" }: { children: React.ReactNode; tone?: "ink" | "gold" | "jade" }) {
  return (
    <div className="my-3 flex items-center gap-3">
      <span className={cn("h-px flex-1", tone === "gold" ? "bg-gold-300" : tone === "jade" ? "bg-jade-300" : "bg-ink-200")} />
      <span className={cn("rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em]", tone === "gold" ? "bg-gold-100 text-gold-600" : tone === "jade" ? "bg-jade-50 text-jade-700" : "bg-ink-100 text-ink-500")}>{children}</span>
      <span className={cn("h-px flex-1", tone === "gold" ? "bg-gold-300" : tone === "jade" ? "bg-jade-300" : "bg-ink-200")} />
    </div>
  );
}

export default function Seats() {
  const { id = "" } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user, token, toast } = useApp();
  const cabin: Cabin = sp.get("cabin") === "BUSINESS" ? "BUSINESS" : "ECONOMY";
  const [pax, setPax] = useState(Math.min(9, Math.max(1, Number(sp.get("pax") ?? 1) || 1)));
  const [flight, setFlight] = useState<FlightView | null>(null);
  const [status, setStatus] = useState<Record<string, SeatStatus> | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [conflict, setConflict] = useState("");
  const [shake, setShake] = useState(0);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(true);
  const [frozen, setFrozen] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const frozenRef = useRef<string | null>(null);
  const selRef = useRef<string[]>([]);
  selRef.current = selected;
  frozenRef.current = frozen;

  const refresh = useCallback(async () => {
    if (frozenRef.current) return;
    try {
      const r = await api.seatMap(id);
      setFlight(r.flight);
      setStatus(r.status);
    } catch {
      setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    refresh();
    const iv = setInterval(refresh, 2500);
    const un = subscribe(refresh);
    return () => {
      clearInterval(iv);
      un();
    };
  }, [refresh]);

  // restore selection saved before sign-in
  useEffect(() => {
    if (!status) return;
    try {
      const raw = sessionStorage.getItem(PENDING_KEY);
      if (raw) {
        const p = JSON.parse(raw) as { id: string; seats: string[]; pax: number };
        sessionStorage.removeItem(PENDING_KEY);
        if (p.id === id) {
          setPax(p.pax);
          setSelected(p.seats.filter((s) => status[s] === "AVAILABLE"));
        }
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!status]);

  // detect seats taken by someone else while the view is live
  useEffect(() => {
    if (!status || frozen) return;
    const lost = selRef.current.filter((s) => status[s] !== "AVAILABLE");
    if (lost.length) {
      setSelected((sel) => sel.filter((s) => !lost.includes(s)));
      setConflict(`Seat ${lost.join(", ")} was just taken by another passenger — your selection was updated. Please choose another seat.`);
      setShake((k) => k + 1);
    }
  }, [status, frozen]);

  // live demand: other passengers book random seats
  useEffect(() => {
    if (!live || !flight || flight.status === "CANCELLED") return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(async () => {
        const s = await api.rivalTake(id);
        if (s) toast("info", `Seat ${s} just booked`, "Another passenger reserved it — inventory updated live.");
        loop();
      }, 16000 + Math.random() * 12000);
    };
    loop();
    return () => clearTimeout(t);
  }, [live, id, flight?.status, toast]);

  const pricing = useMemo(() => {
    if (!flight) return { lines: [] as { seat: string; def: SeatDef; total: number; base: number }[], total: 0 };
    const lines = selected.map((s) => {
      const def = SEAT_MAP.get(s)!;
      const b = breakdown(def.cabin === "BUSINESS" ? flight.baseBiz : flight.baseEco);
      return { seat: s, def, base: b.base, total: b.total + def.fee };
    });
    return { lines, total: lines.reduce((a, l) => a + l.total, 0) };
  }, [flight, selected]);

  const click = (def: SeatDef) => {
    if (!status) return;
    if (status[def.id] !== "AVAILABLE") {
      toast("error", `Seat ${def.id} unavailable`, status[def.id] === "HELD" ? "Another passenger is checking out with this seat." : "This seat is already booked.");
      return;
    }
    setConflict("");
    setSelected((sel) => {
      if (sel.includes(def.id)) return sel.filter((s) => s !== def.id);
      const next = [...sel, def.id];
      return next.length > pax ? next.slice(next.length - pax) : next;
    });
  };

  const changePax = (n: number) => {
    const v = Math.min(9, Math.max(1, n));
    setPax(v);
    setSelected((s) => s.slice(0, v));
  };

  const autoSelect = () => {
    if (!status) return;
    const rows = cabin === "BUSINESS" ? BUSINESS_ROWS : ECONOMY_ROWS;
    const cols = cabin === "BUSINESS" ? BUSINESS_COLS : ECONOMY_COLS;
    const half = cols.length / 2;
    const sides = [cols.slice(0, half), cols.slice(half)];
    let pick: string[] | null = null;
    outer: for (const r of rows) {
      for (const side of sides) {
        for (let i = 0; i + pax <= side.length; i++) {
          const g = side.slice(i, i + pax).map((c) => `${r}${c}`);
          if (g.length === pax && g.every((s) => status[s] === "AVAILABLE" && !SEAT_MAP.get(s)!.fee)) {
            pick = g;
            break outer;
          }
        }
      }
    }
    if (!pick) {
      const free = [...SEAT_MAP.values()].filter((d) => d.cabin === cabin && status[d.id] === "AVAILABLE" && d.fee === 0).slice(0, pax);
      pick = free.map((d) => d.id);
    }
    if (!pick.length) return toast("error", "No seats available in this cabin");
    setConflict("");
    setSelected(pick);
    toast("success", "Best seats selected", pick.join(", "));
  };

  const rival = async () => {
    const target = selected[0];
    if (target) {
      frozenRef.current = target; // freeze the view before the inventory changes so it goes stale
      setFrozen(target);
    }
    const taken = await api.rivalTake(id, target);
    if (!taken) {
      frozenRef.current = null;
      setFrozen(null);
      return;
    }
    if (target && taken === target) {
      toast("info", `A rival just booked ${target}`, "Your screen is now stale. Click Continue and watch the server reject the request.");
    } else {
      frozenRef.current = null;
      setFrozen(null);
      toast("info", `Seat ${taken} booked by a rival`, "Select a seat first to stage a direct collision.");
      refresh();
    }
  };

  const proceed = async () => {
    if (!flight) return;
    if (selected.length !== pax) return;
    if (!user) {
      try {
        sessionStorage.setItem(PENDING_KEY, JSON.stringify({ id, seats: selected, pax }));
      } catch {
        /* ignore */
      }
      toast("info", "Sign in to continue", "Your seat selection will be waiting for you.");
      nav(`/auth?next=${encodeURIComponent(`/flight/${id}/seats?pax=${pax}&cabin=${cabin}`)}`);
      return;
    }
    setBusy(true);
    setConflict("");
    try {
      const b = await api.holdSeats(token, { flightId: id, seats: selected });
      nav(`/checkout/${b.id}`);
    } catch (e) {
      setFrozen(null);
      frozenRef.current = null;
      const r = await api.seatMap(id);
      setFlight(r.flight);
      setStatus(r.status);
      setSelected((sel) => sel.filter((s) => r.status[s] === "AVAILABLE"));
      setConflict(errMsg(e));
      setShake((k) => k + 1);
      toast("error", "Reservation rejected by the server", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (notFound) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <h2 className="font-display text-2xl font-bold">Flight not found</h2>
        <Link to="/" className="mt-4 inline-block font-semibold text-jade-700">Back to search</Link>
      </div>
    );
  }

  const al = flight ? AIRLINE_MAP.get(flight.airline)! : null;
  const unavailable = flight && (flight.status === "CANCELLED" || flight.dep < Date.now());
  const rowSeats = (row: number, cols: string[]) => cols.map((c) => SEAT_MAP.get(`${row}${c}`)!);
  const freeCount = status ? Object.values(status).filter((s) => s === "AVAILABLE").length : 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-ink-100 to-ink-50 pb-20">
      <div className="bg-gradient-to-r from-ink-950 to-ink-800 py-6 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <button onClick={() => nav(-1)} className="flex items-center gap-2 text-sm font-semibold text-ink-200 hover:text-white"><ArrowLeft size={16} /> Back to results</button>
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-200">
            <span className="rounded-full bg-jade-500/20 px-3 py-1 text-jade-200">1 · Seats</span><span>→</span><span>2 · Passengers</span><span>→</span><span>3 · Payment</span><span>→</span><span>4 · E-ticket</span>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 pt-8 sm:px-6 lg:grid-cols-[1fr_400px]">
        {/* aircraft */}
        <div>
          <AnimatePresence>
            {conflict && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0, x: shake ? [0, -8, 8, -5, 5, 0] : 0 }} exit={{ opacity: 0 }} key={shake} className="mb-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
                <AlertTriangle className="mt-0.5 shrink-0" size={18} />
                <div className="flex-1">{conflict}</div>
                <button onClick={() => setConflict("")}><X size={16} /></button>
              </motion.div>
            )}
            {frozen && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-5 flex items-start gap-3 rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm font-medium text-gold-600">
                <Swords className="mt-0.5 shrink-0" size={18} />
                <div>
                  <b>Stale view:</b> a rival passenger booked seat <b>{frozen}</b> a moment ago, but this screen hasn’t refreshed — exactly like a slow browser. Press <b>Continue</b> and the server will reject the reservation.
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-3xl font-extrabold text-ink-900">Choose your seats</h1>
              <p className="mt-1 text-sm text-ink-500">Tap a seat to select it. Select {pax} seat{pax > 1 ? "s" : ""} — one per traveller. Business Class is shown separately.</p>
            </div>
            <button onClick={() => setLive((l) => !l)} className={cn("flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition", live ? "border-jade-300 bg-jade-50 text-jade-700" : "border-ink-200 bg-white text-ink-500")}>
              <Radio size={14} className={live ? "animate-pulse" : ""} /> Live inventory {live ? "ON" : "OFF"}
            </button>
          </div>

          {!status || !flight ? (
            <Skeleton className="mx-auto h-[640px] max-w-md rounded-[100px]" />
          ) : unavailable ? (
            <div className="rounded-3xl bg-white p-10 text-center shadow">
              <Lock className="mx-auto mb-3 text-ink-400" size={34} />
              <div className="font-display text-xl font-bold">{flight.status === "CANCELLED" ? "This flight was cancelled by the airline" : "This flight has already departed"}</div>
              <Link to="/" className="mt-4 inline-block font-semibold text-jade-700">Search other flights</Link>
            </div>
          ) : (
            <div className="relative mx-auto max-w-[440px]">
              {/* wings */}
              <div className="pointer-events-none absolute -left-20 top-[34%] hidden h-52 w-24 bg-gradient-to-l from-ink-200 to-ink-100 sm:block" style={{ clipPath: "polygon(100% 0, 100% 100%, 0 78%, 0 38%)" }} />
              <div className="pointer-events-none absolute -right-20 top-[34%] hidden h-52 w-24 bg-gradient-to-r from-ink-200 to-ink-100 sm:block" style={{ clipPath: "polygon(0 0, 0 100%, 100% 78%, 100% 38%)" }} />

              <div className="relative overflow-hidden rounded-t-[170px] rounded-b-[50px] border-4 border-ink-200 bg-white px-4 pb-10 pt-24 shadow-2xl shadow-ink-900/10 sm:px-8">
                <div className="absolute left-1/2 top-6 h-10 w-24 -translate-x-1/2 rounded-t-[60px] bg-gradient-to-b from-ink-700 to-ink-500 opacity-90" />
                <div className="absolute left-1/2 top-16 -translate-x-1/2 text-[10px] font-bold uppercase tracking-[0.25em] text-ink-300">Cockpit</div>

                <div className="mb-1 flex items-center justify-center gap-2 text-center">
                  <Crown size={15} className="text-gold-500" />
                  <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-gold-600">Business Class · 2-2</span>
                </div>
                <div className="rounded-3xl bg-gradient-to-b from-gold-50 to-white p-3 ring-1 ring-gold-200">
                  <div className="mb-2 grid grid-cols-[1fr_28px_1fr] text-center text-[10px] font-bold text-gold-500">
                    <div className="flex justify-around"><span>A</span><span>C</span></div><span /><div className="flex justify-around"><span>D</span><span>F</span></div>
                  </div>
                  {BUSINESS_ROWS.map((r, ri) => (
                    <div key={r} className="mb-2 grid grid-cols-[1fr_28px_1fr] items-center">
                      <div className="flex justify-around">{rowSeats(r, ["A", "C"]).map((d, i) => <Seat key={d.id} def={d} status={status[d.id]} selected={selected.includes(d.id)} onClick={() => click(d)} pos={ri * 4 + i} />)}</div>
                      <div className="text-center text-[11px] font-bold text-gold-500">{r}</div>
                      <div className="flex justify-around">{rowSeats(r, ["D", "F"]).map((d, i) => <Seat key={d.id} def={d} status={status[d.id]} selected={selected.includes(d.id)} onClick={() => click(d)} pos={ri * 4 + i + 2} />)}</div>
                    </div>
                  ))}
                </div>

                <Divider>Galley · Lavatories</Divider>
                <div className="mb-1 text-center text-xs font-extrabold uppercase tracking-[0.2em] text-jade-700">Economy · 3-3</div>
                <div className="mb-2 grid grid-cols-[1fr_28px_1fr] text-center text-[10px] font-bold text-ink-400">
                  <div className="flex justify-around"><span>A</span><span>B</span><span>C</span></div><span /><div className="flex justify-around"><span>D</span><span>E</span><span>F</span></div>
                </div>
                {ECONOMY_ROWS.map((r, ri) => (
                  <div key={r}>
                    {r === 6 && <Divider tone="jade">Front zone · rows 6–9 · +{inr(PREFERRED_FEE)}</Divider>}
                    {r === 10 && <Divider>Standard · free seat selection</Divider>}
                    {r === 14 && <Divider>Exit rows 14–15 · extra legroom · +{inr(LEGROOM_FEE)}</Divider>}
                    {r === 16 && <Divider>Standard · free seat selection</Divider>}
                    <div className="relative mb-1.5 grid grid-cols-[1fr_28px_1fr] items-center">
                      <div className="flex justify-around">{rowSeats(r, ["A", "B", "C"]).map((d, i) => <Seat key={d.id} def={d} status={status[d.id]} selected={selected.includes(d.id)} onClick={() => click(d)} pos={ri * 6 + i} />)}</div>
                      <div className="text-center text-[11px] font-bold text-ink-400">{r}</div>
                      <div className="flex justify-around">{rowSeats(r, ["D", "E", "F"]).map((d, i) => <Seat key={d.id} def={d} status={status[d.id]} selected={selected.includes(d.id)} onClick={() => click(d)} pos={ri * 6 + i + 3} />)}</div>
                      {r === 14 && (<><span className="absolute -left-5 top-1/2 -translate-y-1/2 -rotate-90 rounded bg-rose-100 px-1 text-[8px] font-extrabold text-rose-600 sm:-left-8">EXIT</span><span className="absolute -right-5 top-1/2 -translate-y-1/2 rotate-90 rounded bg-rose-100 px-1 text-[8px] font-extrabold text-rose-600 sm:-right-8">EXIT</span></>)}
                    </div>
                  </div>
                ))}
                <div className="mt-6 text-center text-[10px] font-bold uppercase tracking-[0.25em] text-ink-300">Rear galley</div>
              </div>
            </div>
          )}
        </div>

        {/* summary */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
            {flight && al ? (
              <div className="bg-gradient-to-br from-ink-900 to-ink-700 p-5 text-white">
                <div className="flex items-center gap-3">
                  <AirlineLogo code={flight.airline} size={40} />
                  <div>
                    <div className="font-display font-bold">{al.name} · {flight.flightNo}</div>
                    <div className="text-xs text-ink-200">{fmtDate(flight.dep)} · {fmtDur(flight.duration)} · {flight.stops ? `1 stop via ${flight.via}` : "Non-stop"}</div>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <div><div className="font-display text-2xl font-extrabold">{fmtTime(flight.dep)}</div><div className="text-sm font-bold text-jade-200">{flight.from}</div></div>
                  <div className="flex-1 px-4"><div className="h-px bg-gradient-to-r from-transparent via-jade-300 to-transparent" /></div>
                  <div className="text-right"><div className="font-display text-2xl font-extrabold">{fmtTime(flight.arr)}</div><div className="text-sm font-bold text-jade-200">{flight.to}</div></div>
                </div>
              </div>
            ) : <Skeleton className="h-36 rounded-none" />}

            <div className="space-y-5 p-5">
              <div className="flex items-center justify-between">
                <div><div className="text-sm font-bold text-ink-900">Travellers</div><div className="text-xs text-ink-400">{freeCount} seats free on this flight</div></div>
                <div className="flex items-center gap-3">
                  <button onClick={() => changePax(pax - 1)} disabled={pax <= 1} className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 transition hover:border-jade-400 disabled:opacity-30"><Minus size={15} /></button>
                  <span className="w-4 text-center font-display text-lg font-bold">{pax}</span>
                  <button onClick={() => changePax(pax + 1)} disabled={pax >= 9} className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 transition hover:border-jade-400 disabled:opacity-30"><Plus size={15} /></button>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-400">
                  <span>Selected seats</span>
                  <span className={selected.length === pax ? "text-jade-600" : ""}>{selected.length} / {pax}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-ink-100"><motion.div className="h-full rounded-full bg-gradient-to-r from-jade-400 to-jade-600" animate={{ width: `${(selected.length / pax) * 100}%` }} /></div>
                <div className="mt-3 space-y-2">
                  <AnimatePresence initial={false}>
                    {pricing.lines.map((l) => (
                      <motion.div key={l.seat} layout initial={{ opacity: 0, x: 20, height: 0 }} animate={{ opacity: 1, x: 0, height: "auto" }} exit={{ opacity: 0, x: -20, height: 0 }} className="overflow-hidden">
                        <div className="flex items-center justify-between rounded-xl bg-ink-50 px-3.5 py-2.5">
                          <div className="flex items-center gap-3">
                            <span className={cn("flex h-9 w-11 items-center justify-center rounded-lg font-mono text-sm font-bold text-white", l.def.cabin === "BUSINESS" ? "bg-gold-500" : "bg-jade-600")}>{l.seat}</span>
                            <div className="text-xs">
                              <div className="font-semibold text-ink-800">{l.def.cabin === "BUSINESS" ? "Business" : "Economy"} · {l.def.window ? "Window" : l.def.aisle ? "Aisle" : "Middle"}</div>
                              {l.def.fee > 0 && <div className="text-ink-400">incl. {inr(l.def.fee)} {l.def.kind === "legroom" ? "legroom" : "front zone"} fee</div>}
                            </div>
                          </div>
                          <span className="font-display text-sm font-bold">{inr(l.total)}</span>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  {selected.length === 0 && <div className="rounded-xl border border-dashed border-ink-200 px-4 py-5 text-center text-sm text-ink-400">No seats selected yet</div>}
                </div>
              </div>

              <div className="flex items-end justify-between border-t border-dashed border-ink-200 pt-4">
                <div><div className="text-xs font-bold uppercase tracking-wider text-ink-400">Total (incl. taxes)</div><div className="text-[11px] text-ink-400">Final fare is calculated by the server</div></div>
                <div className="font-display text-3xl font-extrabold text-ink-900"><AnimatedNumber value={pricing.total} format={inr} /></div>
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-gold-50 px-3.5 py-3 text-xs font-medium text-gold-600">
                <Clock size={15} className="mt-0.5 shrink-0" />
                Your seats are locked for 10 minutes once you continue, and released automatically if payment isn’t completed.
              </div>

              <Button size="lg" className="w-full" disabled={selected.length !== pax || !!unavailable} loading={busy} onClick={proceed}>
                {user ? (selected.length === pax ? "Continue to passenger details" : `Select ${pax - selected.length} more seat${pax - selected.length > 1 ? "s" : ""}`) : "Sign in to continue"}
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={autoSelect} icon={<Wand2 size={15} />}>Auto-select</Button>
                <Button variant="outline" size="sm" onClick={rival} icon={<Swords size={15} />}>Rival grabs seat</Button>
              </div>
              <p className="text-center text-[11px] leading-relaxed text-ink-400">“Rival grabs seat” stages a race: another passenger books your seat while your screen is stale — the server rejects the double booking.</p>
            </div>

            <div className="border-t border-ink-100 bg-ink-50/60 p-5">
              <div className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-400"><Sparkles size={13} /> Legend</div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs font-semibold text-ink-600">
                {[
                  ["border-jade-200 bg-white", "Available"],
                  ["border-jade-700 bg-jade-600", "Selected"],
                  ["border-ink-100 bg-ink-100", "Booked"],
                  ["border-gold-300 bg-gold-100", "Held (checkout)"],
                  ["border-gold-400 bg-gold-50", "Business"],
                  ["border-ink-500 bg-ink-50", `Legroom +${inr(LEGROOM_FEE)}`],
                  ["border-jade-400 bg-jade-50", `Front zone +${inr(PREFERRED_FEE)}`],
                ].map(([c, l]) => (
                  <div key={l} className="flex items-center gap-2"><span className={cn("h-5 w-5 rounded-t-md rounded-b border-2", c)} />{l}</div>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
