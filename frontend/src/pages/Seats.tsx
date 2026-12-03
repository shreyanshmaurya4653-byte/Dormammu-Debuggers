import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, Check, Clock, Lock, X } from "lucide-react";
import { AirlineLogo, AnimatedNumber, Button, Skeleton } from "../components/ui";
import { useApp } from "../context/AppContext";
import { errMsg } from "../lib/api";
import type { Cabin } from "../lib/data";
import { flightsApi, type FlightDetailResponse } from "../lib/flights";
import { seatsApi, type FlightSeatsResponse, type SeatItem } from "../lib/seats";
import { fmtDate, fmtDur, fmtTime, inr } from "../lib/format";
import { cn } from "../utils/cn";

function SeatButton({
  seat,
  selectedByMe,
  busy,
  onClick,
}: {
  seat: SeatItem;
  selectedByMe: boolean;
  busy: boolean;
  onClick: () => void;
}) {
  const isFirstOrBiz = seat.cabinClass === "FIRST" || seat.cabinClass === "BUSINESS";
  const base = "relative flex items-center justify-center border-2 text-[10px] font-bold transition-colors";
  const size = isFirstOrBiz ? "h-11 w-11 rounded-t-2xl rounded-b-lg" : "h-9 w-9 rounded-t-xl rounded-b-md";

  let tone = "";
  let content: React.ReactNode = seat.seatNumber.replace(/^\d+/, "");

  if (selectedByMe) {
    tone = "border-jade-700 bg-jade-600 text-white shadow-lg shadow-jade-600/40";
    content = <Check size={15} strokeWidth={3} />;
  } else if (seat.status === "BOOKED" || seat.status === "BLOCKED") {
    tone = "cursor-not-allowed border-ink-100 bg-ink-100 text-ink-300";
    content = <X size={12} />;
  } else if (seat.status === "LOCKED") {
    tone = "cursor-not-allowed border-gold-300 bg-gold-100 text-gold-600";
    content = <Clock size={12} />;
  } else if (isFirstOrBiz) {
    tone = "border-gold-400 bg-gold-50 text-gold-700 hover:bg-gold-200";
  } else {
    tone = "border-jade-200 bg-white text-ink-600 hover:border-jade-500 hover:bg-jade-100";
  }

  return (
    <motion.button
      whileHover={seat.status === "AVAILABLE" || selectedByMe ? { scale: 1.1, y: -2 } : {}}
      whileTap={seat.status === "AVAILABLE" || selectedByMe ? { scale: 0.92 } : {}}
      disabled={busy || (!selectedByMe && seat.status !== "AVAILABLE")}
      onClick={onClick}
      title={`${seat.seatNumber} · ${seat.cabinClass} · ${seat.status}${seat.price ? ` · ${inr(seat.price)}` : ""}`}
      className={cn(base, size, tone)}
    >
      {content}
    </motion.button>
  );
}

function groupRows(seats: SeatItem[]) {
  const byRow = new Map<number, SeatItem[]>();
  for (const s of seats) {
    const match = /^(\d+)/.exec(s.seatNumber);
    const row = match ? Number(match[1]) : 0;
    const list = byRow.get(row) ?? [];
    list.push(s);
    byRow.set(row, list);
  }
  return Array.from(byRow.entries()).sort((a, b) => a[0] - b[0]);
}

export default function Seats() {
  const { id = "" } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user, token, toast } = useApp();
  const pax = Math.min(9, Math.max(1, Number(sp.get("pax") ?? 1) || 1));

  const [flight, setFlight] = useState<FlightDetailResponse | null>(null);
  const [seatData, setSeatData] = useState<FlightSeatsResponse | null>(null);
  const [myLockedIds, setMyLockedIds] = useState<string[]>([]);
  const [busySeatId, setBusySeatId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [f, s] = await Promise.all([
        flightsApi.getFlight(id),
        seatsApi.getFlightSeats(id),
      ]);
      setFlight(f);
      setSeatData(s);
      setError("");
    } catch (e) {
      setError(errMsg(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const allSeats = useMemo(() => {
    if (!seatData) return [];
    return [
      ...seatData.cabins.FIRST,
      ...seatData.cabins.BUSINESS,
      ...seatData.cabins.PREMIUM_ECONOMY,
      ...seatData.cabins.ECONOMY,
    ];
  }, [seatData]);

  const myLockedSeats = useMemo(
    () => allSeats.filter((s) => myLockedIds.includes(s.id)),
    [allSeats, myLockedIds]
  );

  const totalPrice = useMemo(
    () => myLockedSeats.reduce((sum, s) => sum + (s.price ?? flight?.fares.baseFare ?? 0), 0),
    [myLockedSeats, flight]
  );

  const toggleSeat = async (seat: SeatItem) => {
    if (!user || !token) {
      toast("info", "Sign in required", "Sign in to lock seats on the server.");
      nav(`/auth?next=${encodeURIComponent(`/flight/${id}/seats?pax=${pax}`)}`);
      return;
    }

    const isMine = myLockedIds.includes(seat.id);
    if (!isMine && myLockedIds.length >= pax) {
      toast("info", `Up to ${pax} seat${pax > 1 ? "s" : ""}`, "Release a locked seat first to choose another.");
      return;
    }

    setBusySeatId(seat.id);
    try {
      if (isMine) {
        await seatsApi.releaseSeat(token, seat.id);
        setMyLockedIds((ids) => ids.filter((x) => x !== seat.id));
        toast("info", `Seat ${seat.seatNumber} released`, "Seat returned to AVAILABLE inventory.");
      } else {
        await seatsApi.lockSeat(token, seat.id);
        setMyLockedIds((ids) => [...ids, seat.id]);
        toast("success", `Seat ${seat.seatNumber} locked`, "Held for 10 minutes in PostgreSQL.");
      }
      await load();
    } catch (e) {
      toast("error", "Seat action failed", errMsg(e));
      await load();
    } finally {
      setBusySeatId(null);
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <AlertTriangle className="mx-auto mb-3 text-rose-500" size={36} />
        <h1 className="font-display text-2xl font-bold text-ink-900">Unable to load seat map</h1>
        <p className="mt-2 text-sm text-ink-500">{error}</p>
        <Link to="/" className="mt-6 inline-block rounded-xl bg-ink-900 px-6 py-3 text-sm font-bold text-white">Back to search</Link>
      </div>
    );
  }

  if (!flight || !seatData) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-12">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const cabinSections: { key: Cabin; title: string; seats: SeatItem[] }[] = [
    { key: "FIRST", title: "First Class", seats: seatData.cabins.FIRST },
    { key: "BUSINESS", title: "Business Class", seats: seatData.cabins.BUSINESS },
    { key: "PREMIUM_ECONOMY", title: "Premium Economy", seats: seatData.cabins.PREMIUM_ECONOMY },
    { key: "ECONOMY", title: "Economy Class", seats: seatData.cabins.ECONOMY },
  ];

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="bg-gradient-to-r from-ink-950 to-ink-800 pb-16 pt-8 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <button onClick={() => nav(-1)} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-jade-200 hover:text-white">
            <ArrowLeft size={16} /> Back to results
          </button>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <AirlineLogo code={flight.airline.code} size={52} />
              <div>
                <div className="font-display text-2xl font-extrabold">
                  {flight.originAirport.code} → {flight.destinationAirport.code} · {flight.flightNumber}
                </div>
                <div className="text-sm text-ink-200">
                  {flight.airline.name} · {fmtDate(flight.departureTime)} · {fmtTime(flight.departureTime)} – {fmtTime(flight.arrivalTime)} ({fmtDur(flight.durationMinutes)})
                </div>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-2.5 text-sm backdrop-blur">
              <span className="font-bold text-jade-300">{seatData.availableSeats}</span> / {seatData.totalSeats} seats available
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto -mt-8 grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-[1fr_340px]">
        <div className="rounded-3xl bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 pb-4">
            <div className="font-display text-lg font-bold text-ink-900">Select your seats</div>
            <div className="flex flex-wrap gap-3 text-xs font-semibold text-ink-600">
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-jade-300 bg-white" /> Available</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-jade-600" /> Your lock</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-gold-300 bg-gold-100" /> Locked</span>
              <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-ink-200" /> Booked</span>
            </div>
          </div>

          <div className="space-y-8">
            {cabinSections.map(
              (sec) =>
                sec.seats.length > 0 && (
                  <div key={sec.key}>
                    <div className="mb-3 text-xs font-bold uppercase tracking-widest text-ink-400">{sec.title}</div>
                    <div className="space-y-2">
                      {groupRows(sec.seats).map(([rowNum, rowSeats]) => (
                        <div key={rowNum} className="flex items-center justify-center gap-2">
                          <span className="w-7 text-right font-mono text-xs font-bold text-ink-400">{rowNum}</span>
                          <div className="flex items-center gap-1.5">
                            {rowSeats.slice(0, 3).map((s) => (
                              <SeatButton
                                key={s.id}
                                seat={s}
                                selectedByMe={myLockedIds.includes(s.id)}
                                busy={busySeatId === s.id}
                                onClick={() => toggleSeat(s)}
                              />
                            ))}
                          </div>
                          <div className="w-5" />
                          <div className="flex items-center gap-1.5">
                            {rowSeats.slice(3).map((s) => (
                              <SeatButton
                                key={s.id}
                                seat={s}
                                selectedByMe={myLockedIds.includes(s.id)}
                                busy={busySeatId === s.id}
                                onClick={() => toggleSeat(s)}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
            )}
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-3xl bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
            <div className="mb-4 flex items-center justify-between">
              <div className="font-display text-lg font-bold">Locked seats ({myLockedSeats.length}/{pax})</div>
              <Lock size={16} className="text-jade-600" />
            </div>

            {myLockedSeats.length === 0 ? (
              <p className="text-sm text-ink-500">Click an available seat to acquire a 10-minute server-side lock.</p>
            ) : (
              <div className="space-y-2.5">
                {myLockedSeats.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-xl bg-jade-50 px-3.5 py-2.5 text-sm">
                    <div>
                      <span className="font-mono font-bold text-jade-800">{s.seatNumber}</span>
                      <span className="ml-2 text-xs text-ink-500">{s.cabinClass}</span>
                    </div>
                    <span className="font-semibold text-ink-800">{inr(s.price ?? flight.fares.baseFare)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-ink-100 pt-3">
                  <span className="text-sm font-bold text-ink-700">Estimated seat total</span>
                  <span className="font-display text-xl font-extrabold text-jade-700">
                    <AnimatedNumber value={totalPrice} format={inr} />
                  </span>
                </div>
              </div>
            )}

            <Button
              className="mt-5 w-full"
              size="lg"
              disabled={myLockedSeats.length === 0}
              onClick={() => nav(`/checkout/${flight.id}`)}
            >
              Continue to checkout
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
