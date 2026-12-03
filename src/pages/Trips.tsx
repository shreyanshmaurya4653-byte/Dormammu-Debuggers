import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowRight, BadgeCheck, CheckCircle2, Clock, Plane, QrCode, Ticket, Undo2, Wallet } from "lucide-react";
import { AirlineLogo, Button, Modal, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../context/AppContext";
import { AIRLINE_MAP } from "../lib/data";
import { REFUND_TIERS, api, checkinWindow, errMsg, refundPolicy, refundStage, subscribe, type Booking } from "../lib/server";
import { fmtDate, fmtDateTime, fmtDur, fmtTime, hoursUntil, inr, mmss } from "../lib/format";
import { cn } from "../utils/cn";

type Tab = "ALL" | "UPCOMING" | "PENDING" | "CANCELLED" | "FAILED";

function RefundTimeline({ b, now }: { b: Booking; now: number }) {
  if (!b.refund) return null;
  const stage = refundStage(b.refund, now);
  const steps = ["Refund initiated", "Processing with bank", "Credited to source"];
  return (
    <div className="rounded-2xl bg-jade-50 p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-jade-800"><Wallet size={16} /> Refund {inr(b.refund.amount)} <span className="font-medium text-jade-700">({b.refund.percent}% of {inr(b.fare.total)})</span></div>
        <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold", stage === 2 ? "bg-jade-600 text-white" : "bg-gold-100 text-gold-600")}>{stage === 2 ? "REFUND CREDITED" : stage === 1 ? "PROCESSING" : "INITIATED"}</span>
      </div>
      <div className="relative flex justify-between">
        <div className="absolute left-4 right-4 top-4 h-1 rounded-full bg-jade-200" />
        <motion.div className="absolute left-4 top-4 h-1 rounded-full bg-jade-600" animate={{ width: `calc(${(stage / 2) * 100}% - ${stage === 2 ? 2 : stage === 1 ? 1 : 0}rem)` }} transition={{ duration: 0.8 }} />
        {steps.map((s, i) => (
          <div key={s} className="relative z-10 flex w-1/3 flex-col items-center text-center first:items-start last:items-end">
            <div className={cn("flex h-9 w-9 items-center justify-center rounded-full border-4 border-jade-50 text-xs font-bold transition", i <= stage ? "bg-jade-600 text-white" : "bg-jade-200 text-jade-700")}>
              {i < stage || (i === 2 && stage === 2) ? <CheckCircle2 size={16} /> : i === stage ? <span className="h-2 w-2 animate-ping rounded-full bg-white" /> : i + 1}
            </div>
            <div className={cn("mt-2 text-[11px] font-semibold", i <= stage ? "text-jade-800" : "text-jade-600/60")}>{s}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 font-mono text-[11px] text-jade-700">{b.refund.id} · {b.refund.reason}</div>
    </div>
  );
}

function TripCard({ b, now, onCancel, i }: { b: Booking; now: number; onCancel: (b: Booking) => void; i: number }) {
  const nav = useNavigate();
  const f = b.flight;
  const al = AIRLINE_MAP.get(f.airline)!;
  const win = checkinWindow(b, now);
  const left = b.holdUntil - now;
  const departed = f.dep < now;
  return (
    <motion.div layout initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ delay: i * 0.05 }} className="overflow-hidden rounded-3xl border border-ink-100 bg-white shadow-sm transition hover:shadow-xl hover:shadow-ink-900/8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-ink-50/70 px-6 py-3.5">
        <div className="flex items-center gap-3">
          <AirlineLogo code={f.airline} size={34} />
          <div>
            <div className="text-sm font-bold text-ink-900">{al.name} · {f.flightNo}</div>
            <div className="text-xs text-ink-400">Booked {fmtDateTime(b.createdAt)}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {b.pnr && <span className="rounded-lg bg-ink-900 px-3 py-1 font-mono text-sm font-bold tracking-widest text-white">{b.pnr}</span>}
          <StatusChip status={b.status} />
        </div>
      </div>

      <div className="grid gap-6 p-6 md:grid-cols-[1.4fr_1fr]">
        <div className="flex items-center gap-4">
          <div><div className="font-display text-3xl font-extrabold">{f.from}</div><div className="font-display text-lg font-bold text-jade-700">{fmtTime(f.dep)}</div></div>
          <div className="flex flex-1 flex-col items-center"><div className="text-[11px] font-semibold text-ink-400">{fmtDur(f.duration)}</div><div className="relative h-px w-full bg-gradient-to-r from-ink-200 via-jade-400 to-ink-200"><Plane size={16} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 bg-white text-jade-600" fill="currentColor" /></div><div className="text-[11px] font-semibold text-ink-400">{fmtDate(f.dep)}</div></div>
          <div className="text-right"><div className="font-display text-3xl font-extrabold">{f.to}</div><div className="font-display text-lg font-bold text-jade-700">{fmtTime(f.arr)}</div></div>
        </div>
        <div className="flex items-center justify-between gap-4 md:justify-end">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Seats</div>
            <div className="mt-1 flex flex-wrap gap-1">{b.seats.map((s) => <span key={s} className="rounded-md bg-jade-50 px-2 py-0.5 font-mono text-xs font-bold text-jade-700">{s}</span>)}</div>
          </div>
          <div className="text-right"><div className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Total</div><div className="font-display text-xl font-extrabold">{inr(b.fare.total)}</div></div>
        </div>
      </div>

      {b.status === "CANCELLED" && (
        <div className="space-y-3 px-6 pb-6">
          <div className="text-sm text-ink-500">{b.cancelReason}</div>
          <RefundTimeline b={b} now={now} />
        </div>
      )}
      {(b.status === "FAILED" || b.status === "EXPIRED") && <div className="px-6 pb-5 text-sm text-ink-500">{b.failureReason} No money was captured and no e-ticket was issued.</div>}

      <div className="flex flex-wrap items-center gap-3 border-t border-ink-100 px-6 py-4">
        {b.status === "CONFIRMED" && (
          <>
            <Button size="sm" onClick={() => nav(`/booking/${b.pnr}`)} icon={<Ticket size={15} />}>E-ticket</Button>
            {b.checkedIn ? (
              <Button size="sm" variant="gold" onClick={() => nav(`/checkin/${b.pnr}`)} icon={<BadgeCheck size={15} />}>Boarding pass</Button>
            ) : (
              <Button size="sm" variant={win.open ? "dark" : "outline"} onClick={() => nav(`/checkin/${b.pnr}`)} icon={<QrCode size={15} />}>
                {win.open ? "Web check-in" : win.closed ? "Check-in closed" : `Check-in in ${hoursUntil(win.opens)}`}
              </Button>
            )}
            {!b.checkedIn && !departed && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" onClick={() => onCancel(b)} icon={<Undo2 size={15} />}>Cancel booking</Button>}
            {b.checkedIn && <span className="text-xs font-semibold text-ink-400">Checked in — cancellation unavailable</span>}
          </>
        )}
        {b.status === "PENDING" && (
          <>
            <span className="flex items-center gap-2 text-sm font-bold text-gold-600"><Clock size={16} /> Hold ends in {mmss(left)}</span>
            <Button size="sm" variant="gold" className="ml-auto" onClick={() => nav(`/checkout/${b.id}`)} icon={<ArrowRight size={15} />}>Resume payment</Button>
          </>
        )}
        {(b.status === "EXPIRED" || b.status === "FAILED") && <Button size="sm" variant="outline" onClick={() => nav(`/flight/${b.flightId}/seats?pax=${b.seats.length}&cabin=${b.fare.lines[0]?.cabin ?? "ECONOMY"}`)}>Retry with updated availability</Button>}
      </div>
    </motion.div>
  );
}

export default function Trips() {
  const { user, token, toast } = useApp();
  const nav = useNavigate();
  const [list, setList] = useState<Booking[] | null>(null);
  const [tab, setTab] = useState<Tab>("ALL");
  const [now, setNow] = useState(Date.now());
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.myBookings(token).then(setList).catch((e) => toast("error", "Could not load trips", errMsg(e)));
  }, [token, toast]);

  useEffect(() => {
    if (!user) {
      nav(`/auth?next=${encodeURIComponent("/trips")}`, { replace: true });
      return;
    }
    load();
    return subscribe(load);
  }, [user, load, nav]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const groups = useMemo(() => {
    const l = list ?? [];
    return {
      ALL: l,
      UPCOMING: l.filter((b) => b.status === "CONFIRMED"),
      PENDING: l.filter((b) => b.status === "PENDING"),
      CANCELLED: l.filter((b) => b.status === "CANCELLED"),
      FAILED: l.filter((b) => b.status === "FAILED" || b.status === "EXPIRED"),
    } as Record<Tab, Booking[]>;
  }, [list]);

  const confirmCancel = async () => {
    if (!cancelling) return;
    setBusy(true);
    try {
      const r = await api.cancelBooking(token, cancelling.id);
      toast("success", "Booking cancelled", `Refund of ${inr(r.refund?.amount ?? 0)} initiated.`);
      setCancelling(null);
      load();
    } catch (e) {
      toast("error", "Cancellation failed", errMsg(e));
    }
    setBusy(false);
  };

  const tabs: [Tab, string][] = [["ALL", "All trips"], ["UPCOMING", "Upcoming"], ["PENDING", "Awaiting payment"], ["CANCELLED", "Cancelled"], ["FAILED", "Unsuccessful"]];
  const shown = groups[tab];
  const pct = cancelling ? refundPolicy(cancelling.flight.dep, now) : 0;

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="relative bg-gradient-to-r from-ink-950 to-ink-800 py-12 text-white">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
          <h1 className="font-display text-4xl font-extrabold">My Trips</h1>
          <p className="mt-2 text-ink-200">View e-tickets, check in online, cancel bookings and track refunds.</p>
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <div className="scroll-thin -mt-12 mb-6 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-ink-100">
          {tabs.map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={cn("relative whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition", tab === k ? "text-white" : "text-ink-600 hover:bg-ink-50")}>
              {tab === k && <motion.span layoutId="trip-tab" className="absolute inset-0 rounded-xl bg-ink-900" transition={{ type: "spring", damping: 28, stiffness: 340 }} />}
              <span className="relative z-10 flex items-center gap-2">{l}<span className={cn("rounded-full px-1.5 text-[11px] font-bold", tab === k ? "bg-white/20" : "bg-ink-100")}>{groups[k].length}</span></span>
            </button>
          ))}
        </div>

        {!list ? (
          <div className="space-y-4"><Skeleton className="h-52" /><Skeleton className="h-52" /></div>
        ) : shown.length === 0 ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center rounded-3xl border border-dashed border-ink-200 bg-white px-6 py-20 text-center">
            <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-jade-50 text-jade-600"><Plane size={36} /></div>
            <div className="font-display text-2xl font-bold">No trips here yet</div>
            <p className="mt-2 max-w-sm text-sm text-ink-500">Search a flight, pick your seat and complete a sandbox payment — your e-ticket will appear here.</p>
            <Link to="/" className="mt-6 rounded-xl bg-jade-600 px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-jade-500">Find flights</Link>
          </motion.div>
        ) : (
          <div className="space-y-5">
            <AnimatePresence>
              {shown.map((b, i) => <TripCard key={b.id} b={b} now={now} i={i} onCancel={setCancelling} />)}
            </AnimatePresence>
          </div>
        )}
      </div>

      <Modal open={!!cancelling} onClose={() => !busy && setCancelling(null)} maxWidth="max-w-lg">
        {cancelling && (
          <div className="p-7">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600"><AlertTriangle size={28} /></div>
            <h3 className="font-display text-2xl font-extrabold">Cancel booking {cancelling.pnr}?</h3>
            <p className="mt-1 text-sm text-ink-500">{cancelling.flight.from} → {cancelling.flight.to} · {fmtDate(cancelling.flight.dep)} · Seats {cancelling.seats.join(", ")}. Seats will be released immediately.</p>
            <div className="mt-5 overflow-hidden rounded-2xl ring-1 ring-ink-100">
              {REFUND_TIERS.map((t) => (
                <div key={t.label} className={cn("flex items-center justify-between px-4 py-2.5 text-sm", t.percent === pct ? "bg-jade-50 font-bold text-jade-800" : "text-ink-500")}>
                  <span className="flex items-center gap-2">{t.percent === pct && <CheckCircle2 size={15} />}{t.label}</span>
                  <span>{t.percent}% refund</span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between rounded-2xl bg-ink-900 p-4 text-white">
              <div><div className="text-xs text-ink-300">You paid {inr(cancelling.fare.total)} · {pct}% refundable</div><div className="text-sm font-semibold">Refund to original payment method</div></div>
              <div className="font-display text-3xl font-extrabold text-gold-300">{inr(Math.round((cancelling.fare.total * pct) / 100))}</div>
            </div>
            <div className="mt-6 flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setCancelling(null)} disabled={busy}>Keep booking</Button>
              <Button variant="danger" className="flex-1" loading={busy} onClick={confirmCancel}>Confirm cancellation</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
