import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown, Clock, Crown, Filter, Moon, PlaneTakeoff, RotateCcw, Sun, Sunrise, Sunset, Zap, Armchair, SearchX } from "lucide-react";
import { SearchForm, type SearchState } from "../components/SearchForm";
import { FareCalendar } from "../components/FareCalendar";
import { AirlineLogo, Button, InsightBadge, Modal, Skeleton } from "../components/ui";
import { AIRLINES, AIRLINE_MAP, AIRPORT_MAP, MAX_DATE, MIN_DATE, timeBucket, type Cabin } from "../lib/data";
import { api, cheapestByDate, errMsg, subscribe, type FlightView } from "../lib/server";
import { dayDiff, fmtDate, fmtDateLong, fmtDur, fmtTime, inr, parseISODate, toISODate } from "../lib/format";
import { cn } from "../utils/cn";

type Sort = "CHEAPEST" | "FASTEST" | "EARLIEST";
const BUCKETS = [
  { k: "EARLY", l: "Before 6 AM", i: <Moon size={16} /> },
  { k: "MORNING", l: "6 AM – 12 PM", i: <Sunrise size={16} /> },
  { k: "AFTERNOON", l: "12 PM – 6 PM", i: <Sun size={16} /> },
  { k: "EVENING", l: "After 6 PM", i: <Sunset size={16} /> },
];

function FlightCard({ f, cabin, pax, index, cheapest, fastest, onSelect }: { f: FlightView; cabin: Cabin; pax: number; index: number; cheapest: boolean; fastest: boolean; onSelect: () => void }) {
  const [open, setOpen] = useState(false);
  const fare = f.fare[cabin];
  const ins = f.insight[cabin];
  const left = f.avail[cabin];
  const soldOut = left < pax;
  const al = AIRLINE_MAP.get(f.airline)!;
  const plus = dayDiff(f.dep, f.arr);
  const lines = [
    { l: `Base fare × ${pax}`, v: fare.base * pax },
    { l: `Taxes & GST (12%) × ${pax}`, v: fare.gst * pax },
    { l: `Airport & user development fee × ${pax}`, v: fare.fee * pax },
  ];
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ delay: Math.min(index, 8) * 0.05, type: "spring", damping: 26, stiffness: 260 }}
      className={cn("overflow-hidden rounded-3xl border bg-white shadow-sm transition hover:shadow-xl hover:shadow-ink-900/8", soldOut ? "border-ink-100 opacity-70" : "border-ink-100 hover:border-jade-300")}
    >
      <div className="grid gap-5 p-5 sm:p-6 xl:grid-cols-[210px_1fr_230px] xl:items-center">
        <div className="flex items-center gap-3">
          <AirlineLogo code={f.airline} />
          <div className="min-w-0">
            <div className="truncate font-display font-bold text-ink-900">{al.name}</div>
            <div className="text-xs font-medium text-ink-400">{f.flightNo} · {f.aircraft.replace("Airbus ", "").replace("Boeing ", "")}</div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {cheapest && <span className="rounded-md bg-jade-600 px-1.5 py-0.5 text-[10px] font-bold text-white">CHEAPEST</span>}
              {fastest && <span className="rounded-md bg-ink-800 px-1.5 py-0.5 text-[10px] font-bold text-white">FASTEST</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <div className="text-center">
            <div className="font-display text-2xl font-extrabold text-ink-900 sm:text-3xl">{fmtTime(f.dep)}</div>
            <div className="text-sm font-bold text-ink-600">{f.from}</div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center px-1">
            <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink-500"><Clock size={12} />{fmtDur(f.duration)}</div>
            <div className="relative h-5 w-full">
              <div className="absolute left-0 right-0 top-1/2 h-px bg-gradient-to-r from-ink-200 via-jade-400 to-ink-200" />
              <span className="absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full border-2 border-jade-500 bg-white" />
              <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-jade-500" />
              {f.stops > 0 && <span className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-gold-500 bg-white" />}
              <PlaneTakeoff size={16} className="absolute left-1/2 -top-0.5 -translate-x-1/2 text-jade-600 opacity-0 transition group-hover:opacity-100" />
            </div>
            <div className={cn("mt-1 text-xs font-semibold", f.stops ? "text-gold-600" : "text-jade-600")}>{f.stops ? `1 stop · ${f.via}` : "Non-stop"}</div>
          </div>
          <div className="text-center">
            <div className="font-display text-2xl font-extrabold text-ink-900 sm:text-3xl">
              {fmtTime(f.arr)}
              {plus > 0 && <sup className="ml-0.5 text-xs font-bold text-rose-500">+{plus}</sup>}
            </div>
            <div className="text-sm font-bold text-ink-600">{f.to}</div>
          </div>
        </div>

        <div className="flex flex-row items-center justify-between gap-3 border-t border-dashed border-ink-200 pt-4 xl:flex-col xl:items-end xl:border-l xl:border-t-0 xl:pl-5 xl:pt-0">
          <div className="xl:text-right">
            <InsightBadge label={ins.label} pct={ins.pct} compact />
            <div className="mt-2 font-display text-3xl font-extrabold text-ink-900">{inr(fare.total)}</div>
            <div className="text-xs text-ink-400">per traveller · incl. taxes</div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <Button onClick={onSelect} disabled={soldOut} variant={cabin === "BUSINESS" ? "gold" : "primary"}>
              {soldOut ? "Sold out" : "Select seats"}
            </Button>
            {!soldOut && left <= 9 && <span className="text-xs font-bold text-rose-500">Only {left} seats left</span>}
          </div>
        </div>
      </div>

      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between border-t border-ink-100 bg-ink-50/70 px-6 py-2.5 text-xs font-semibold text-ink-600 transition hover:bg-jade-50">
        <span className="flex items-center gap-2">
          <span>Fare breakdown · {pax} traveller{pax > 1 ? "s" : ""}</span>
          <span className="text-ink-400">·</span>
          <span>{f.terminal} · {ins.avg > 0 && `route avg base ${inr(ins.avg)}`}</span>
        </span>
        <ChevronDown size={16} className={cn("transition", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="grid gap-6 border-t border-ink-100 bg-ink-50/40 p-6 md:grid-cols-2">
              <div className="space-y-2.5 text-sm">
                {lines.map((l) => (
                  <div key={l.l} className="flex justify-between"><span className="text-ink-500">{l.l}</span><span className="font-semibold text-ink-800">{inr(l.v)}</span></div>
                ))}
                <div className="flex justify-between border-t border-ink-200 pt-2.5 text-base"><span className="font-bold text-ink-900">Total</span><span className="font-display font-extrabold text-jade-700">{inr(fare.total * pax)}</span></div>
                <div className="text-xs text-ink-400">Seat fees (extra legroom / front zone) are added at seat selection.</div>
              </div>
              <div className="space-y-2 text-sm text-ink-600">
                <div>{fmtDateLong(f.dep)}</div>
                <div>{AIRPORT_MAP.get(f.from)?.name} → {AIRPORT_MAP.get(f.to)?.name}</div>
                <div>{f.aircraft} · Business: {inr(f.fare.BUSINESS.total)} · Economy: {inr(f.fare.ECONOMY.total)}</div>
                <div className="text-xs text-ink-400">Fare labelled <b>{ins.label.toLowerCase()}</b> against all {f.from}→{f.to} flights in the schedule ({ins.pct > 0 ? "+" : ""}{ins.pct}% vs route average).</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function Results() {
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const from = sp.get("from") ?? "DEL";
  const to = sp.get("to") ?? "BOM";
  const date = sp.get("date") ?? MIN_DATE;
  const pax = Math.min(9, Math.max(1, Number(sp.get("pax") ?? 1) || 1));
  const cabin: Cabin = sp.get("cabin") === "BUSINESS" ? "BUSINESS" : "ECONOMY";

  const [flights, setFlights] = useState<FlightView[] | null>(null);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<Sort>("CHEAPEST");
  const [airlines, setAirlines] = useState<string[]>([]);
  const [stops, setStops] = useState<"ANY" | "0" | "1">("ANY");
  const [buckets, setBuckets] = useState<string[]>([]);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [calOpen, setCalOpen] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  useEffect(() => {
    let live = true;
    setFlights(null);
    setError("");
    setAirlines([]);
    setBuckets([]);
    setStops("ANY");
    setMaxPrice(null);
    api
      .search({ from, to, date, pax, cabin })
      .then((r) => live && setFlights(r))
      .catch((e) => live && setError(errMsg(e)));
    return () => {
      live = false;
    };
  }, [from, to, date, pax, cabin]);

  const prices = useMemo(() => (flights ?? []).map((f) => f.fare[cabin].total), [flights, cabin]);
  const pMin = prices.length ? Math.min(...prices) : 0;
  const pMax = prices.length ? Math.max(...prices) : 0;
  const cap = maxPrice ?? pMax;

  const filtered = useMemo(() => {
    if (!flights) return [];
    // refresh availability from live inventory when db changes
    void tick;
    let r = flights.filter((f) => f.fare[cabin].total <= cap);
    if (airlines.length) r = r.filter((f) => airlines.includes(f.airline));
    if (stops !== "ANY") r = r.filter((f) => f.stops === Number(stops));
    if (buckets.length) r = r.filter((f) => buckets.includes(timeBucket(f.dep)));
    return [...r].sort((a, b) => (sort === "CHEAPEST" ? a.fare[cabin].total - b.fare[cabin].total : sort === "FASTEST" ? a.duration - b.duration : a.dep - b.dep));
  }, [flights, cabin, cap, airlines, stops, buckets, sort, tick]);

  const cheapestId = useMemo(() => (flights?.length ? [...flights].sort((a, b) => a.fare[cabin].total - b.fare[cabin].total)[0].id : ""), [flights, cabin]);
  const fastestId = useMemo(() => (flights?.length ? [...flights].sort((a, b) => a.duration - b.duration)[0].id : ""), [flights]);

  const airlineMin = useMemo(() => {
    const m = new Map<string, number>();
    (flights ?? []).forEach((f) => m.set(f.airline, Math.min(m.get(f.airline) ?? Infinity, f.fare[cabin].total)));
    return m;
  }, [flights, cabin]);

  const strip = useMemo(() => {
    void tick;
    const d = cheapestByDate(from, to, cabin, pax);
    const base = parseISODate(date);
    const out: { date: string; fare?: number; label?: string }[] = [];
    for (let i = -3; i <= 3; i++) {
      const x = new Date(base);
      x.setDate(x.getDate() + i);
      const iso = toISODate(x);
      if (iso < MIN_DATE || iso > MAX_DATE) continue;
      out.push({ date: iso, fare: d.byDate[iso]?.fare, label: d.byDate[iso]?.label });
    }
    return { out, min: d.min };
  }, [from, to, cabin, pax, date, tick]);

  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(sp);
    n.set(k, v);
    setSp(n);
  };
  const resetFilters = () => {
    setAirlines([]);
    setBuckets([]);
    setStops("ANY");
    setMaxPrice(null);
  };
  const toggle = (arr: string[], v: string, set: (x: string[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const sortInfo: Record<Sort, string> = {
    CHEAPEST: filtered.length ? inr(Math.min(...filtered.map((f) => f.fare[cabin].total))) : "—",
    FASTEST: filtered.length ? fmtDur(Math.min(...filtered.map((f) => f.duration))) : "—",
    EARLIEST: filtered.length ? fmtTime(Math.min(...filtered.map((f) => f.dep))) : "—",
  };
  const searchInitial: Partial<SearchState> = { from, to, date, pax, cabin };
  const activeFilters = airlines.length + buckets.length + (stops !== "ANY" ? 1 : 0) + (maxPrice !== null && maxPrice < pMax ? 1 : 0);

  return (
    <div className="bg-ink-50">
      <div className="relative bg-gradient-to-b from-ink-950 to-ink-800 pb-24 pt-8">
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3 text-white">
            <div>
              <div className="flex items-center gap-3 font-display text-3xl font-extrabold">
                {from}
                <PlaneTakeoff className="text-jade-300" />
                {to}
              </div>
              <div className="mt-1 text-sm text-ink-200">
                {AIRPORT_MAP.get(from)?.city} to {AIRPORT_MAP.get(to)?.city} · {fmtDateLong(date)} · {pax} traveller{pax > 1 ? "s" : ""} · {cabin === "BUSINESS" ? "Business" : "Economy"}
              </div>
            </div>
            <button onClick={() => setCalOpen(true)} className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20">
              <CalendarDays size={16} /> Fare calendar
            </button>
          </div>
          <SearchForm compact initial={searchInitial} />
        </div>
      </div>

      <div className="relative z-10 mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
        {/* date strip */}
        <div className="scroll-thin mb-6 flex gap-2 overflow-x-auto rounded-3xl bg-white p-2.5 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
          {strip.out.map((d) => {
            const sel = d.date === date;
            const best = d.fare !== undefined && d.fare === strip.min;
            return (
              <motion.button
                key={d.date}
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => setParam("date", d.date)}
                className={cn(
                  "relative min-w-[112px] flex-1 rounded-2xl px-3 py-3 text-center transition",
                  sel ? "bg-ink-900 text-white shadow-lg" : "hover:bg-jade-50"
                )}
              >
                <div className={cn("text-xs font-semibold", sel ? "text-jade-200" : "text-ink-500")}>{fmtDate(d.date)}</div>
                <div className={cn("mt-0.5 font-display text-base font-bold", d.fare === undefined ? "text-ink-300" : sel ? "text-white" : d.label === "LOW" ? "text-jade-700" : d.label === "HIGH" ? "text-gold-600" : "text-ink-800")}>
                  {d.fare !== undefined ? inr(d.fare) : "No flights"}
                </div>
                {best && <span className={cn("absolute -top-1.5 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-[9px] font-bold", sel ? "bg-gold-400 text-ink-950" : "bg-jade-600 text-white")}>CHEAPEST</span>}
              </motion.button>
            );
          })}
        </div>

        <div className="grid gap-6 pb-20 lg:grid-cols-[290px_1fr]">
          {/* filters */}
          <aside>
            <button onClick={() => setShowFilters((s) => !s)} className="mb-3 flex w-full items-center justify-between rounded-2xl bg-white px-5 py-3.5 font-semibold shadow-sm ring-1 ring-ink-100 lg:hidden">
              <span className="flex items-center gap-2"><Filter size={16} /> Filters {activeFilters > 0 && <span className="rounded-full bg-jade-600 px-2 text-xs text-white">{activeFilters}</span>}</span>
              <ChevronDown size={16} className={cn("transition", showFilters && "rotate-180")} />
            </button>
            <div className={cn("space-y-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100 lg:sticky lg:top-24 lg:block", showFilters ? "block" : "hidden")}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-lg font-bold"><Filter size={18} className="text-jade-600" /> Filters</div>
                {activeFilters > 0 && (
                  <button onClick={resetFilters} className="flex items-center gap-1 text-xs font-bold text-jade-700 hover:underline"><RotateCcw size={12} /> Reset</button>
                )}
              </div>

              <div>
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-400">Airline</div>
                <div className="space-y-1">
                  {AIRLINES.map((a) => {
                    const min = airlineMin.get(a.code);
                    const on = airlines.includes(a.code);
                    return (
                      <button
                        key={a.code}
                        disabled={min === undefined}
                        onClick={() => toggle(airlines, a.code, setAirlines)}
                        className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition disabled:opacity-40", on ? "bg-jade-50 ring-1 ring-jade-300" : "hover:bg-ink-50")}
                      >
                        <span className={cn("flex h-5 w-5 items-center justify-center rounded-md border-2 text-[11px] font-bold transition", on ? "border-jade-600 bg-jade-600 text-white" : "border-ink-200")}>{on && "✓"}</span>
                        <span className="flex-1 text-sm font-semibold text-ink-800">{a.name}</span>
                        <span className="text-xs font-bold text-ink-500">{min !== undefined ? inr(min) : "—"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-400">Stops</div>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-ink-50 p-1">
                  {([["ANY", "Any"], ["0", "Non-stop"], ["1", "1 stop"]] as const).map(([k, l]) => (
                    <button key={k} onClick={() => setStops(k)} className={cn("rounded-lg py-2 text-xs font-bold transition", stops === k ? "bg-white text-jade-700 shadow" : "text-ink-500 hover:text-ink-800")}>{l}</button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-400">Departure time</div>
                <div className="grid grid-cols-2 gap-2">
                  {BUCKETS.map((b) => {
                    const on = buckets.includes(b.k);
                    return (
                      <button key={b.k} onClick={() => toggle(buckets, b.k, setBuckets)} className={cn("flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-3 text-center transition", on ? "border-jade-500 bg-jade-50 text-jade-800" : "border-ink-100 text-ink-600 hover:border-ink-300")}>
                        {b.i}
                        <span className="text-[11px] font-bold leading-tight">{b.l}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-400">
                  <span>Max price</span>
                  <span className="text-sm normal-case text-ink-900">{inr(cap)}</span>
                </div>
                <input type="range" className="w-full" min={pMin} max={pMax} step={10} disabled={!flights?.length || pMin === pMax} value={cap} onChange={(e) => setMaxPrice(Number(e.target.value))} />
                <div className="mt-1 flex justify-between text-xs text-ink-400"><span>{inr(pMin)}</span><span>{inr(pMax)}</span></div>
              </div>
            </div>
          </aside>

          {/* results */}
          <section>
            <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-ink-100">
              {([["CHEAPEST", "Cheapest", <Armchair key="a" size={15} />], ["FASTEST", "Fastest", <Zap key="b" size={15} />], ["EARLIEST", "Earliest", <Sunrise key="c" size={15} />]] as const).map(([k, l, ic]) => (
                <button key={k} onClick={() => setSort(k)} className={cn("relative rounded-xl px-3 py-2.5 text-left transition", sort === k ? "text-white" : "text-ink-600 hover:bg-ink-50")}>
                  {sort === k && <motion.span layoutId="sort-pill" className="absolute inset-0 rounded-xl bg-ink-900" transition={{ type: "spring", damping: 28, stiffness: 340 }} />}
                  <span className="relative z-10 flex items-center gap-1.5 text-sm font-bold">{ic}{l}</span>
                  <span className={cn("relative z-10 text-xs font-semibold", sort === k ? "text-jade-200" : "text-ink-400")}>{sortInfo[k]}</span>
                </button>
              ))}
            </div>

            {flights && (
              <div className="mb-3 flex items-center justify-between px-1 text-sm">
                <span className="font-semibold text-ink-700">{filtered.length} of {flights.length} flights</span>
                <span className="flex items-center gap-1 text-ink-400">{cabin === "BUSINESS" ? <Crown size={14} className="text-gold-500" /> : null} Sorted by {sort.toLowerCase()}</span>
              </div>
            )}

            {!flights && !error && (
              <div className="space-y-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="rounded-3xl border border-ink-100 bg-white p-6">
                    <div className="flex gap-6"><Skeleton className="h-12 w-12" /><Skeleton className="h-12 flex-1" /><Skeleton className="h-12 w-40" /></div>
                  </div>
                ))}
                <div className="text-center text-sm font-semibold text-ink-400">Searching {AIRLINES.length} airlines for {from} → {to}…</div>
              </div>
            )}

            {error && <div className="rounded-2xl bg-rose-50 p-6 text-rose-700">{error}</div>}

            {flights && filtered.length === 0 && (
              <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center rounded-3xl border border-dashed border-ink-200 bg-white px-6 py-16 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-ink-100 text-ink-500"><SearchX size={30} /></div>
                <div className="font-display text-xl font-bold">{flights.length ? "No flights match your filters" : "No flights on this date"}</div>
                <p className="mt-2 max-w-sm text-sm text-ink-500">{flights.length ? "Try clearing a filter or widening the price range." : "Try another day from the date strip above or open the fare calendar."}</p>
                <Button className="mt-5" variant="outline" onClick={flights.length ? resetFilters : () => setCalOpen(true)}>{flights.length ? "Reset filters" : "Open fare calendar"}</Button>
              </motion.div>
            )}

            <div className="space-y-4">
              <AnimatePresence>
                {filtered.map((f, i) => (
                  <FlightCard
                    key={f.id}
                    f={f}
                    cabin={cabin}
                    pax={pax}
                    index={i}
                    cheapest={f.id === cheapestId}
                    fastest={f.id === fastestId}
                    onSelect={() => nav(`/flight/${f.id}/seats?pax=${pax}&cabin=${cabin}`)}
                  />
                ))}
              </AnimatePresence>
            </div>
          </section>
        </div>
      </div>

      <Modal open={calOpen} onClose={() => setCalOpen(false)} maxWidth="max-w-3xl">
        <FareCalendar
          compact
          from={from}
          to={to}
          cabin={cabin}
          pax={pax}
          selected={date}
          onPick={(d) => {
            setParam("date", d);
            setCalOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}
