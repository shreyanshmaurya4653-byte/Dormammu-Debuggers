import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, Loader2 } from "lucide-react";
import { MAX_DATE, MIN_DATE, type Cabin } from "../lib/data";
import { parseISODate, toISODate, inr } from "../lib/format";
import { fareCalendarApi, type FareDay } from "../lib/fareCalendar";
import { errMsg } from "../lib/api";
import { cn } from "../utils/cn";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function FareCalendar({ from, to, cabin, selected, onPick, compact }: { from: string; to: string; cabin: Cabin; pax?: number; selected?: string; onPick?: (date: string) => void; compact?: boolean }) {
  const startMonth = parseISODate(selected && selected >= MIN_DATE && selected <= MAX_DATE ? selected : MIN_DATE);
  const [cursor, setCursor] = useState({ y: startMonth.getFullYear(), m: startMonth.getMonth() });
  const [fares, setFares] = useState<FareDay[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const first = parseISODate(MIN_DATE), last = parseISODate(MAX_DATE);
  const minIdx = first.getFullYear() * 12 + first.getMonth(), maxIdx = last.getFullYear() * 12 + last.getMonth(), curIdx = cursor.y * 12 + cursor.m;
  const monthStart = new Date(cursor.y, cursor.m, 1);
  const queryFrom = toISODate(monthStart < first ? first : monthStart);

  useEffect(() => {
    let active = true;
    if (from === to) { setFares([]); return; }
    setLoading(true); setError("");
    fareCalendarApi.get(from, to, queryFrom, cabin).then(rows => { if (active) setFares(rows); }).catch(e => { if (active) { setFares([]); setError(errMsg(e)); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, queryFrom, cabin]);

  const fareByDate = useMemo(() => new Map(fares.map(f => [f.date, f])), [fares]);
  const shift = (d: number) => { const idx = curIdx + d; if (idx >= minIdx && idx <= maxIdx) setCursor({ y: Math.floor(idx / 12), m: idx % 12 }); };
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array.from({ length: monthStart.getDay() }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => toISODate(new Date(cursor.y, cursor.m, i + 1)))];

  return <div className={cn("rounded-3xl bg-white", compact ? "p-4" : "p-5 shadow-xl shadow-ink-900/5 ring-1 ring-ink-100 sm:p-7")}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><div className="font-display text-xl font-bold text-ink-900">{monthStart.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</div><div className="text-sm text-ink-500">Live lowest fares · {from} → {to} · {cabin}</div></div><div className="flex items-center gap-2">{loading && <Loader2 className="animate-spin text-jade-600" size={17}/>}<button onClick={() => shift(-1)} disabled={curIdx <= minIdx} className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-200 transition hover:border-jade-400 disabled:opacity-30"><ChevronLeft size={18}/></button><button onClick={() => shift(1)} disabled={curIdx >= maxIdx} className="flex h-10 w-10 items-center justify-center rounded-full border border-ink-200 transition hover:border-jade-400 disabled:opacity-30"><ChevronRight size={18}/></button></div></div>
    {error && <div className="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">Could not load fares: {error}</div>}
    {!error && !loading && fares.length === 0 && <div className="mb-4 flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 ring-1 ring-amber-200"><CalendarDays size={15}/> No available flights were returned for this 30-day window. You can still select a date to search.</div>}
    <div className="grid grid-cols-7 gap-1.5 sm:gap-2">{DOW.map(d=><div key={d} className="pb-1 text-center text-[11px] font-bold uppercase tracking-wider text-ink-400">{d}</div>)}{cells.map((d,i)=>{if(!d)return <div key={`e${i}`}/>;const inSchedule=d>=MIN_DATE&&d<=MAX_DATE;const fare=fareByDate.get(d);const isSel=selected===d;return <button key={d} disabled={!inSchedule} onClick={()=>inSchedule&&onPick?.(d)} className={cn("flex min-h-[64px] flex-col items-center justify-center rounded-2xl border p-1.5 text-center transition",inSchedule?"border-jade-200 bg-jade-50/60 text-ink-900 hover:border-jade-500 hover:bg-jade-100":"cursor-not-allowed border-transparent bg-ink-50/60 text-ink-300",isSel&&"ring-2 ring-jade-600 ring-offset-2")}><span className="text-xs font-bold">{Number(d.slice(8))}</span>{inSchedule&&fare?<><span className="mt-1 text-[10px] font-bold text-jade-700">{inr(fare.price)}</span><span className="text-[9px] text-ink-400">{fare.availableSeats} seats</span></>:inSchedule?<span className="mt-1 text-[10px] font-medium text-ink-400">Search</span>:null}</button>})}</div>
  </div>;
}
