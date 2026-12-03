import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeftRight, Armchair, CalendarDays, Crown, Minus, Plus, Search, Users } from "lucide-react";
import { AirportInput } from "./AirportInput";
import { Button } from "./ui";
import { MAX_DATE, MIN_DATE, type Cabin } from "../lib/data";
import { fmtDateLong, parseISODate, toISODate } from "../lib/format";
import { cn } from "../utils/cn";

export interface SearchState {
  from: string;
  to: string;
  date: string;
  pax: number;
  cabin: Cabin;
}

export function defaultDate() {
  const d = parseISODate(MIN_DATE);
  d.setDate(d.getDate() + 3);
  return toISODate(d);
}

export function SearchForm({ initial, compact, onSearch }: { initial?: Partial<SearchState>; compact?: boolean; onSearch?: () => void }) {
  const nav = useNavigate();
  const [s, setS] = useState<SearchState>({
    from: initial?.from ?? "DEL",
    to: initial?.to ?? "BOM",
    date: initial?.date ?? defaultDate(),
    pax: initial?.pax ?? 1,
    cabin: initial?.cabin ?? "ECONOMY",
  });
  const [err, setErr] = useState("");
  const [shake, setShake] = useState(0);
  const [paxOpen, setPaxOpen] = useState(false);
  const [spin, setSpin] = useState(0);
  const paxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initial) setS((p) => ({ ...p, ...initial } as SearchState));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.from, initial?.to, initial?.date, initial?.pax, initial?.cabin]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (paxRef.current && !paxRef.current.contains(e.target as Node)) setPaxOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const submit = () => {
    let e = "";
    if (!s.from || !s.to) e = "Choose both origin and destination airports.";
    else if (s.from === s.to) e = "Origin and destination can’t be the same airport.";
    else if (!s.date || s.date < MIN_DATE || s.date > MAX_DATE) e = `Pick a date between ${fmtDateLong(MIN_DATE)} and ${fmtDateLong(MAX_DATE)} (30-day flight schedule).`;
    setErr(e);
    if (e) {
      setShake((x) => x + 1);
      return;
    }
    onSearch?.();
    nav(`/search?from=${s.from}&to=${s.to}&date=${s.date}&pax=${s.pax}&cabin=${s.cabin}`);
  };

  return (
    <div className={cn("rounded-3xl bg-white", compact ? "p-4 shadow-lg shadow-ink-900/5 ring-1 ring-ink-100" : "p-5 shadow-2xl shadow-ink-950/30 sm:p-6")}>
      <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.4 }}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-ink-50 p-1">
            {(
              [
                { id: "ECONOMY", label: "Economy" },
                { id: "PREMIUM_ECONOMY", label: "Premium" },
                { id: "BUSINESS", label: "Business" },
                { id: "FIRST", label: "First" },
              ] as { id: Cabin; label: string }[]
            ).map((c) => (
              <button
                key={c.id}
                onClick={() => setS({ ...s, cabin: c.id })}
                className={cn("relative flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition", s.cabin === c.id ? "text-white" : "text-ink-600 hover:text-ink-900")}
              >
                {s.cabin === c.id && (
                  <motion.span
                    layoutId={compact ? "cab-c" : "cab-h"}
                    className={cn("absolute inset-0 rounded-lg", c.id === "BUSINESS" || c.id === "FIRST" ? "bg-gradient-to-r from-gold-500 to-gold-600" : "bg-ink-900")}
                    transition={{ type: "spring", damping: 28, stiffness: 340 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {c.id === "BUSINESS" || c.id === "FIRST" ? <Crown size={14} /> : <Armchair size={14} />}
                  {c.label}
                </span>
              </button>
            ))}
          </div>
          <div className="text-xs font-medium text-ink-400">Live Neon PostgreSQL airport & flight search</div>
        </div>

        <div className="grid gap-3 xl:grid-cols-[1fr_auto_1fr_200px_170px_auto] xl:items-center">
          <AirportInput label="From" value={s.from} onChange={(from) => setS({ ...s, from })} icon="from" />
          <div className="flex justify-center xl:-mx-1">
            <motion.button
              aria-label="Swap airports"
              onClick={() => {
                setS({ ...s, from: s.to, to: s.from });
                setSpin((x) => x + 180);
              }}
              animate={{ rotate: spin }}
              whileHover={{ scale: 1.12 }}
              whileTap={{ scale: 0.9 }}
              className="z-10 flex h-11 w-11 items-center justify-center rounded-full border border-ink-200 bg-white text-jade-600 shadow-md hover:border-jade-400 "
            >
              <ArrowLeftRight size={18} />
            </motion.button>
          </div>
          <AirportInput label="To" value={s.to} onChange={(to) => setS({ ...s, to })} icon="to" />

          <div className="flex h-[76px] flex-col justify-center rounded-2xl border border-ink-200 bg-white px-4 transition focus-within:border-jade-500 focus-within:ring-4 focus-within:ring-jade-500/15 hover:border-ink-300">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">
              <CalendarDays size={12} /> Departure
            </span>
            <input
              type="date"
              value={s.date}
              min={MIN_DATE}
              max={MAX_DATE}
              onChange={(e) => setS({ ...s, date: e.target.value })}
              className="w-full bg-transparent font-display text-base font-bold text-ink-900 outline-none"
            />
            <span className="text-xs text-ink-400">{s.date ? parseISODate(s.date).toLocaleDateString("en-IN", { weekday: "long" }) : "—"}</span>
          </div>

          <div ref={paxRef} className="relative">
            <button
              onClick={() => setPaxOpen((o) => !o)}
              className={cn("flex h-[76px] w-full flex-col justify-center rounded-2xl border bg-white px-4 text-left transition", paxOpen ? "border-jade-500 ring-4 ring-jade-500/15" : "border-ink-200 hover:border-ink-300")}
            >
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">
                <Users size={12} /> Passengers
              </span>
              <span className="font-display text-xl font-bold text-ink-900">
                {s.pax} <span className="text-sm font-semibold text-ink-500">{s.pax > 1 ? "travellers" : "traveller"}</span>
              </span>
            </button>
            <AnimatePresence>
              {paxOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-ink-100 bg-white p-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-ink-900">Travellers</div>
                      <div className="text-xs text-ink-400">Max 9 per booking</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button disabled={s.pax <= 1} onClick={() => setS({ ...s, pax: s.pax - 1 })} className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 text-ink-700 transition hover:border-jade-400 disabled:opacity-30">
                        <Minus size={16} />
                      </button>
                      <span className="w-5 text-center font-display text-lg font-bold">{s.pax}</span>
                      <button disabled={s.pax >= 9} onClick={() => setS({ ...s, pax: s.pax + 1 })} className="flex h-9 w-9 items-center justify-center rounded-full border border-ink-200 text-ink-700 transition hover:border-jade-400 disabled:opacity-30">
                        <Plus size={16} />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Button size="lg" onClick={submit} icon={<Search size={20} />} className="h-[76px] rounded-2xl px-8">
            Search
          </Button>
        </div>

        <AnimatePresence>
          {err && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="mt-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{err}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
