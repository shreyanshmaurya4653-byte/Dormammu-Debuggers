import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeftRight, CalendarRange, Crown, Armchair } from "lucide-react";
import { AirportInput } from "../components/AirportInput";
import { FareCalendar } from "../components/FareCalendar";
import type { Cabin } from "../lib/data";
import { cn } from "../utils/cn";

export default function CalendarPage() {
  const nav = useNavigate();
  const [from, setFrom] = useState("DEL");
  const [to, setTo] = useState("BOM");
  const [cabin, setCabin] = useState<Cabin>("ECONOMY");
  const same = from === to;

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="relative bg-gradient-to-r from-ink-950 to-ink-800 pb-24 pt-12 text-white">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">Schedule explorer</div>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Fare calendar</h1>
          <p className="mt-2 max-w-2xl text-ink-200">Browse the 30-day flight schedule and jump straight to live Neon PostgreSQL flight search for any date.</p>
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
          <div className="rounded-3xl bg-white p-12 text-center text-ink-500 shadow">Choose two different airports to browse dates.</div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <FareCalendar from={from} to={to} cabin={cabin} onPick={(d) => nav(`/search?from=${from}&to=${to}&date=${d}&pax=1&cabin=${cabin}`)} />
            <div className="space-y-4">
              <div className="rounded-3xl bg-gradient-to-br from-ink-900 to-jade-800 p-6 text-white">
                <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-300"><CalendarRange size={15} /> Live fare insights</div>
                <div className="font-display text-xl font-bold">Monthly Lowest Fares</div>
                <p className="mt-2 text-sm text-ink-200">
                  Lowest available fares are retrieved from your SkyBook database. Select any date to see matching flights and current availability.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
