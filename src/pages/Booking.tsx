import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { Download, Printer, QrCode, Ticket, XCircle } from "lucide-react";
import { Button, Confetti, Skeleton, StatusChip } from "../components/ui";
import { ETicket } from "../components/Ticket";
import { useApp } from "../context/AppContext";
import { api, errMsg, type Booking } from "../lib/server";
import { downloadETicket } from "../lib/pdf";
import { inr } from "../lib/format";

export default function BookingPage() {
  const { pnr = "" } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user, token, toast } = useApp();
  const [b, setB] = useState<Booking | null>(null);
  const [err, setErr] = useState("");
  const [dl, setDl] = useState(false);
  const isNew = sp.get("new") === "1";

  useEffect(() => {
    if (!user) {
      nav(`/auth?next=${encodeURIComponent(`/booking/${pnr}`)}`, { replace: true });
      return;
    }
    api.getBooking(token, pnr).then(setB).catch((e) => setErr(errMsg(e)));
  }, [user, token, pnr, nav]);

  if (err)
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <XCircle className="mx-auto mb-4 text-rose-500" size={44} />
        <h2 className="font-display text-2xl font-bold">{err}</h2>
        <Link to="/trips" className="mt-5 inline-block font-semibold text-jade-700">Go to My Trips</Link>
      </div>
    );
  if (!b) return <div className="mx-auto max-w-4xl space-y-4 px-6 py-12"><Skeleton className="h-40" /><Skeleton className="h-96" /></div>;
  if (b.status === "PENDING") return <Navigate to={`/checkout/${b.id}`} replace />;
  if (b.status !== "CONFIRMED" || !b.pnr) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <StatusChip status={b.status} />
        <h2 className="mt-4 font-display text-2xl font-bold">No e-ticket for this booking</h2>
        <p className="mt-2 text-sm text-ink-500">{b.cancelReason ?? b.failureReason ?? "This booking was not confirmed."}</p>
        {b.refund && <p className="mt-2 text-sm font-semibold text-jade-700">Refund of {inr(b.refund.amount)} ({b.refund.percent}%) — see My Trips for status.</p>}
        <Link to="/trips" className="mt-5 inline-block font-semibold text-jade-700">Go to My Trips</Link>
      </div>
    );
  }

  const download = async () => {
    setDl(true);
    try {
      await downloadETicket(b);
      toast("success", "E-ticket downloaded", `SkyBook-ETicket-${b.pnr}.pdf`);
    } catch {
      toast("error", "Could not generate PDF");
    }
    setDl(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-jade-50 via-ink-50 to-ink-50 pb-24">
      {isNew && <Confetti />}
      <div className="mx-auto max-w-4xl px-4 pt-12 sm:px-6">
        <div className="no-print mb-10 text-center">
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", damping: 12, delay: 0.1 }} className="mx-auto mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-jade-400 to-jade-700 shadow-2xl shadow-jade-600/40">
            <svg width="52" height="52" viewBox="0 0 52 52" fill="none"><motion.path d="M13 27 L22 36 L40 16" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.4, duration: 0.6 }} /></svg>
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="font-display text-3xl font-extrabold text-ink-900 sm:text-4xl">
            {isNew ? "You’re booked!" : "Your e-ticket"}
          </motion.h1>
          <p className="mt-2 text-ink-500">Payment verified by our server · Booking <b className="text-jade-700">CONFIRMED</b> · A confirmation was sent to {b.contact?.email}</p>
        </div>

        <ETicket b={b} />

        <div className="no-print mt-8 flex flex-wrap justify-center gap-3">
          <Button size="lg" onClick={download} loading={dl} icon={<Download size={18} />}>Download e-ticket (PDF)</Button>
          <Button size="lg" variant="dark" onClick={() => nav(`/checkin/${b.pnr}`)} icon={<QrCode size={18} />}>Web check-in</Button>
          <Button size="lg" variant="outline" onClick={() => window.print()} icon={<Printer size={18} />}>Print</Button>
          <Button size="lg" variant="outline" onClick={() => nav("/trips")} icon={<Ticket size={18} />}>My Trips</Button>
        </div>
      </div>
    </div>
  );
}
