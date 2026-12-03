import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { MAX_DATE, MIN_DATE, type Cabin } from "../lib/data";
import { cheapestByDate, subscribe } from "../lib/server";
import { fmtDate, inr, parseISODate, toISODate } from "../lib/format";
import { cn } from "../utils/cn";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function FareCalendar({
  from,
  to,
  cabin,
  pax = 1,
  selected,
  onPick,
  compact,
}: {
  from: string;
  to: string;
  cabin: Cabin;
  pax?: number;
  selected?: string;
  onPick?: (date: string) => void;
  compact?: boolean;
}) {
  const startMonth = parseISODate(selected && selected >= MIN_DATE && selected <= MAX_DATE ? selected : MIN_DATE);
  const [cursor, setCursor] = useState({ y: startMonth.getFullYear(), m: startMonth.getMonth() });
  const [tick, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);

  const data = useMemo(() => cheapestByDate(from, to, cabin, pax), [from, to, cabin, pax, tick]);

  const first = parseISODate(MIN_DATE);
  const last = parseISODate(MAX_DATE);
  const minIdx = first.getFullYear() * 12 + first.getMonth();
  const maxIdx = last.getFullYear() * 12 + last.getMonth();
  const curIdx = cursor.y * 12 + cursor.m;

  const shift = (d: number) => {
    const idx = curIdx + d;
    if (idx < minIdx || idx > maxIdx) return;
    setCursor({ y: Math.floor(idx / 12), m: idx % 12 });
  };

  const monthStart = new Date(cursor.y, cursor.m, 1);
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: monthStart.getDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => toISODate(new Date(cursor.y, cursor.m, i + 1))),
  ];
  const monthDates = cells.filter((c): c is string => !!c && !!data.byDate[c]);
  const monthMin = monthDates.length ? monthDates.reduce((a, b) => (data.byDate[a].fare <= data.byDate[b].fare ? a : b)) : null;

  const tone = {
    LOW: "bg-jade-50 border-jade-200 text-jade-800 hover:border-jade-500 hover:bg-jade-100",
    TYPICAL: "bg-white border-ink-100 text-ink-700 hover:border-ink-400",
    HIGH: "bg-gold-50 border-gold-200 text-gold-600 hover:border-gold-500",
  } as const;

  return (
    <div className={cn("rounded-3xl bg-white", compact ? "p-4" : "p-5 shadow-xl shadow-ink-900/5 ring-1 ring-ink-100 sm:p-7")}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-display text-xl font-bold text-ink-900">{monthStart.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</div>
          <div className="text-sm text-ink-500">
            Cheapest fare per day · {from} → {to} · {cabin === "BUSINESS" ? "Business" : "Economy"} · per traveller
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => shift(-1)} disabled={curIdx <= minIdx} className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-200 transition hover:border-jade-400 disabled:opacity-30">
            <ChevronLeft size={18} />
          </button>
          <button onClick={() => shift(1)} disabled={curIdx >= maxIdx} className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-200 transition hover:border-jade-400 disabled:opacity-30">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {DOW.map((d) => (
          <div key={d} className="pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-ink-400">
            {d}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const info = data.byDate[d];
          const isSel = selected === d;
          const isCheap = d === monthMin && !!info;
          const day = Number(d.slice(8));
          if (!info) {
            return (
              <div key={d} className="flex min-h-[58px] flex-col items-center justify-center rounded-xl border border-dashed border-ink-100 bg-ink-50/50 text-ink-300 sm:min-h-[72px]">
                <span className="text-sm font-semibold">{day}</span>
                <span className="text-[10px]">{d < MIN_DATE || d > MAX_DATE ? "—" : "n/a"}</span>
              </div>
            );
          }
          return (
            <motion.button
              key={d}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.012 }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => onPick?.(d)}
              title={`${fmtDate(d)} · ${info.flights} flights · ${info.label.toLowerCase()} fare`}
              className={cn(
                "relative flex min-h-[58px] flex-col items-center justify-center rounded-xl border-2 transition sm:min-h-[72px]",
                tone[info.label],
                isSel && "!border-ink-900 ring-4 ring-ink-900/10",
                isCheap && "shadow-lg shadow-jade-500/30"
              )}
            >
              {isCheap && (
                <span className="absolute -top-2 flex items-center gap-0.5 rounded-full bg-jade-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  <Sparkles size={9} /> BEST
                </span>
              )}
              <span className="text-[11px] font-semibold opacity-60">{day}</span>
              <span className="text-xs font-bold sm:text-sm">{inr(info.fare)}</span>
            </motion.button>
          );
        })}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-4">
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-ink-600">
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-jade-200" /> Low</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border border-ink-200 bg-white" /> Typical</span>
          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-gold-200" /> High</span>
        </div>
        {monthMin && (
          <div className="text-sm text-ink-600">
            Cheapest this month: <span className="font-bold text-jade-700">{fmtDate(monthMin)}</span> from <span className="font-bold text-ink-900">{inr(data.byDate[monthMin].fare)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
