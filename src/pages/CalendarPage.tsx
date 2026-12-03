import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeftRight, ArrowRight, Crown, Armchair, Trophy } from "lucide-react";
import { AirportInput } from "../components/AirportInput";
import { FareCalendar } from "../components/FareCalendar";
import { InsightBadge } from "../components/ui";
import type { Cabin } from "../lib/data";
import { cheapestByDate, subscribe } from "../lib/server";
import { fmtDate, inr } from "../lib/format";
import { cn } from "../utils/cn";

export default function CalendarPage() {
  const nav = useNavigate();
  const [from, setFrom] = useState("DEL");
  const [to, setTo] = useState("BOM");
  const [cabin, setCabin] = useState<Cabin>("ECONOMY");
  const [tick, setTick] = useState(0);
  useEffect(() => subscribe(() => setTick((t) => t + 1)), []);
  const data = useMemo(() => cheapestByDate(from, to, cabin, 1), [from, to, cabin, tick]);
  const best = useMemo(
    () => Object.entries(data.byDate).sort((a, b) => a[1].fare - b[1].fare).slice(0, 5),
    [data]
  );
  const same = from === to;

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="relative bg-gradient-to-r from-ink-950 to-ink-800 pb-24 pt-12 text-white">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">Price insight</div>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Fare calendar</h1>
          <p className="mt-2 max-w-2xl text-ink-200">The cheapest fare for every day of the month, colour-graded against similar flights on the route. Click a day to see its flights.</p>
        </div>
      </div>

      <div className="relative z-10 mx-auto -mt-14 max-w-6xl px-4 sm:px-6">
        <div className="mb-6 grid gap-3 rounded-3xl bg-white p-5 shadow-2xl shadow-ink-950/20 md:grid-cols-[1fr_auto_1fr_auto] md:items-center">
          <AirportInput label="From" value={from} onChange={setFrom} icon="from" />
          <button onClick={() => { setFrom(to); setTo(from); }} className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-ink-200 text-jade-600 transition hover:rotate-180 hover:border-jade-400"><ArrowLeftRight size={18} /></button>
          <AirportInput label="To" value={to} onChange={setTo} icon="to" />
          <div className="inline-flex rounded-xl bg-ink-50 p-1">
            {(["ECONOMY", "BUSINESS"] as Cabin[]).map((c) => (
              <button key={c} onClick={() => setCabin(c)} className={cn("flex items-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition", cabin === c ? (c === "BUSINESS" ? "bg-gold-500 text-white" : "bg-ink-900 text-white") : "text-ink-600")}>
                {c === "BUSINESS" ? <Crown size={15} /> : <Armchair size={15} />}{c === "BUSINESS" ? "Business" : "Economy"}
              </button>
            ))}
          </div>
        </div>

        {same ? (
          <div className="rounded-3xl bg-white p-12 text-center text-ink-500 shadow">Choose two different airports to see fares.</div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <FareCalendar from={from} to={to} cabin={cabin} onPick={(d) => nav(`/search?from=${from}&to=${to}&date=${d}&pax=1&cabin=${cabin}`)} />
            <div className="space-y-4">
              <div className="rounded-3xl bg-gradient-to-br from-ink-900 to-jade-800 p-6 text-white">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300"><Trophy size={15} /> Cheapest day to fly</div>
                {best[0] ? (
                  <>
                    <div className="font-display text-3xl font-extrabold">{fmtDate(best[0][0])}</div>
                    <div className="mt-1 text-jade-200">from <b className="text-white">{inr(best[0][1].fare)}</b> per traveller</div>
                    <div className="mt-3 text-xs text-ink-300">Fares range {inr(data.min)} – {inr(data.max)} over the next 30 days.</div>
                  </>
                ) : <div className="text-ink-300">No flights on this route.</div>}
              </div>
              <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-ink-100">
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-400">Top 5 cheapest days</div>
                <div className="space-y-2">
                  {best.map(([d, v], i) => (
                    <motion.button key={d} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} whileHover={{ x: 4 }} onClick={() => nav(`/search?from=${from}&to=${to}&date=${d}&pax=1&cabin=${cabin}`)} className="flex w-full items-center justify-between rounded-xl bg-ink-50 px-4 py-3 text-left transition hover:bg-jade-50">
                      <div>
                        <div className="text-sm font-bold text-ink-900">{fmtDate(d)}</div>
                        <InsightBadge label={v.label} compact />
                      </div>
                      <div className="flex items-center gap-2 font-display font-bold text-jade-700">{inr(v.fare)}<ArrowRight size={15} /></div>
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
