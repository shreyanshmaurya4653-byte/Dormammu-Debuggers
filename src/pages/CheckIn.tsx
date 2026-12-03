import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Clock, Download, FlaskConical, Lock, QrCode, Unlock, XCircle } from "lucide-react";
import { Button, Confetti, Skeleton, StatusChip } from "../components/ui";
import { BoardingPassCard } from "../components/Ticket";
import { useApp } from "../context/AppContext";
import { api, checkinWindow, errMsg, type Booking } from "../lib/server";
import { downloadBoardingPass } from "../lib/pdf";
import { fmtDateTime, fmtDate, fmtTime, hoursUntil } from "../lib/format";
import { cn } from "../utils/cn";

export default function CheckIn() {
  const { pnr = "" } = useParams();
  const nav = useNavigate();
  const { user, token, toast } = useApp();
  const [b, setB] = useState<Booking | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [fresh, setFresh] = useState(false);

  const load = useCallback(() => {
    api.getBooking(token, pnr).then(setB).catch((e) => setErr(errMsg(e)));
  }, [token, pnr]);

  useEffect(() => {
    if (!user) {
      nav(`/auth?next=${encodeURIComponent(`/checkin/${pnr}`)}`, { replace: true });
      return;
    }
    load();
  }, [user, pnr, load, nav]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  if (err)
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <XCircle className="mx-auto mb-4 text-rose-500" size={44} />
        <h2 className="font-display text-2xl font-bold">{err}</h2>
        <Link to="/trips" className="mt-5 inline-block font-semibold text-jade-700">Go to My Trips</Link>
      </div>
    );
  if (!b) return <div className="mx-auto max-w-4xl space-y-4 px-6 py-12"><Skeleton className="h-40" /><Skeleton className="h-72" /></div>;
  if (b.status !== "CONFIRMED")
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <StatusChip status={b.status} />
        <h2 className="mt-4 font-display text-2xl font-bold">Check-in isn’t available</h2>
        <p className="mt-2 text-sm text-ink-500">Only confirmed bookings can check in.</p>
        <Link to="/trips" className="mt-5 inline-block font-semibold text-jade-700">Go to My Trips</Link>
      </div>
    );

  const win = checkinWindow(b, now);
  const f = b.flight;

  const doCheckin = async () => {
    setBusy(true);
    try {
      const r = await api.checkIn(token, b.id);
      setB(r);
      setFresh(true);
      toast("success", "Checked in!", "Your boarding pass is ready.");
    } catch (e) {
      toast("error", "Check-in failed", errMsg(e));
    }
    setBusy(false);
  };

  const unlock = async () => {
    const r = await api.unlockCheckin(token, b.id);
    setB(r);
    toast("info", "Demo: check-in window opened", "In production this opens automatically 48h before departure.");
  };

  const download = async () => {
    try {
      await downloadBoardingPass(b);
      toast("success", "Boarding pass downloaded");
    } catch {
      toast("error", "Could not generate PDF");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-ink-100 to-ink-50 pb-24">
      {fresh && <Confetti pieces={50} />}
      <div className="relative bg-gradient-to-r from-ink-950 to-ink-800 py-12 text-white">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative mx-auto max-w-4xl px-4 sm:px-6">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">Web check-in · PNR {b.pnr}</div>
          <h1 className="mt-2 font-display text-4xl font-extrabold">{b.checkedIn ? "Your boarding pass" : "Check in online"}</h1>
          <p className="mt-2 text-ink-200">{f.from} → {f.to} · {fmtDate(f.dep)} · departs {fmtTime(f.dep)}</p>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6">
        <AnimatePresence mode="wait">
          {!b.checkedIn ? (
            <motion.div key="pre" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-6">
              <div className={cn("flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6 ring-1", win.open ? "bg-jade-50 ring-jade-200" : win.closed ? "bg-rose-50 ring-rose-200" : "bg-gold-50 ring-gold-200")}>
                <div className="flex items-center gap-4">
                  <div className={cn("flex h-14 w-14 items-center justify-center rounded-2xl text-white", win.open ? "bg-jade-600" : win.closed ? "bg-rose-500" : "bg-gold-500")}>
                    {win.open ? <Unlock /> : win.closed ? <Lock /> : <Clock />}
                  </div>
                  <div>
                    <div className="font-display text-xl font-bold">{win.open ? "Check-in is open" : win.closed ? "Check-in has closed" : "Check-in opens soon"}</div>
                    <div className="text-sm text-ink-600">
                      {win.open ? `Closes ${fmtDateTime(win.closes)} (1 hour before departure)` : win.closed ? "Web check-in closes 1 hour before departure." : `Opens ${fmtDateTime(win.opens)} — in ${hoursUntil(win.opens)} (48 hours before departure)`}
                    </div>
                  </div>
                </div>
                {!win.open && !win.closed && (
                  <Button variant="outline" onClick={unlock} icon={<FlaskConical size={16} />}>Demo: open window now</Button>
                )}
              </div>

              <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                <div className="mb-4 font-display text-lg font-bold">Passengers to check in</div>
                <div className="space-y-2">
                  {b.passengers.map((p) => (
                    <div key={p.seat} className="flex items-center justify-between rounded-2xl bg-ink-50 px-4 py-3">
                      <div className="flex items-center gap-3"><BadgeCheck className="text-jade-500" size={20} /><span className="font-semibold uppercase">{p.firstName} {p.lastName}</span></div>
                      <span className="rounded-lg bg-ink-900 px-3 py-1 font-mono text-sm font-bold text-white">Seat {p.seat}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-6 grid gap-3 text-sm sm:grid-cols-3">
                  {[["Gate", f.gate], ["Boarding", fmtTime(f.dep - 45 * 60000)], ["Terminal", f.terminal]].map(([l, v]) => (
                    <div key={l} className="rounded-2xl border border-ink-100 p-3"><div className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{l}</div><div className="font-display text-xl font-bold">{v}</div></div>
                  ))}
                </div>
                <Button size="lg" className="mt-6 w-full" disabled={!win.open} loading={busy} onClick={doCheckin} icon={<QrCode size={18} />}>
                  {win.open ? "Check in & get boarding pass" : "Check-in not open yet"}
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="post" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 rounded-full bg-jade-100 px-4 py-2 text-sm font-bold text-jade-800"><BadgeCheck size={18} /> Checked in {b.checkedInAt ? fmtDateTime(b.checkedInAt) : ""}</div>
                <div className="flex gap-3">
                  <Button onClick={download} icon={<Download size={16} />}>Download boarding pass</Button>
                  <Button variant="outline" onClick={() => nav("/trips")}>My Trips</Button>
                </div>
              </div>
              {b.boardingPasses?.map((p, i) => <BoardingPassCard key={p.seat} b={b} p={p} index={i} />)}
              <p className="text-center text-xs text-ink-400">Show the QR code at the security checkpoint and boarding gate. Sandbox boarding pass — not valid for real travel.</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
