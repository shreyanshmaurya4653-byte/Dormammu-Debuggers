import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, Clock, Hourglass, Lock, ShieldCheck, TimerOff, UserRound, XCircle } from "lucide-react";
import { AirlineLogo, Button, Field, Modal, Skeleton, StatusChip, inputCls } from "../components/ui";
import { PaymentModal, type PayResult } from "../components/PaymentModal";
import { useApp } from "../context/AppContext";
import { AIRLINE_MAP } from "../lib/data";
import { api, errMsg, HOLD_MS, type Booking, type PassengerInfo } from "../lib/server";
import { fmtDate, fmtDur, fmtTime, inr, mmss } from "../lib/format";
import { cn } from "../utils/cn";

type Form = { firstName: string; lastName: string; age: string; gender: PassengerInfo["gender"] };

function HoldRing({ left }: { left: number }) {
  const pct = Math.max(0, Math.min(1, left / HOLD_MS));
  const r = 30;
  const c = 2 * Math.PI * r;
  const danger = left < 120000;
  return (
    <div className="relative flex h-20 w-20 items-center justify-center">
      <svg width="80" height="80" className="-rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="#e6eef3" strokeWidth="7" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={danger ? "#e11d48" : "#1b9677"} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset .3s linear, stroke .3s" }} />
      </svg>
      <Clock size={18} className={cn("absolute", danger ? "text-rose-500" : "text-jade-600")} />
    </div>
  );
}

const PHASES = [
  { t: "Sandbox order created", d: "Server calculated the fare and created a gateway test order" },
  { t: "Payment completed at gateway", d: "Checkout returned order id, payment id and signature" },
  { t: "Server verifying signature", d: "HMAC-SHA256 recomputed and compared on the backend" },
  { t: "Booking CONFIRMED", d: "Seats committed · PNR and e-ticket issued" },
];

export default function Checkout() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { user, token, toast } = useApp();
  const [b, setB] = useState<Booking | null>(null);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(Date.now());
  const [forms, setForms] = useState<Form[]>([]);
  const [contact, setContact] = useState({ email: user?.email ?? "", phone: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [creating, setCreating] = useState(false);
  const [order, setOrder] = useState<{ orderId: string; amount: number } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [phase, setPhase] = useState<number | null>(null);
  const [verifyErr, setVerifyErr] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api.getBooking(token, id);
      setB(r);
      return r;
    } catch (e) {
      setErr(errMsg(e));
    }
  }, [token, id]);

  useEffect(() => {
    if (!user) {
      nav(`/auth?next=${encodeURIComponent(`/checkout/${id}`)}`, { replace: true });
      return;
    }
    load().then((r) => {
      if (r?.status === "CONFIRMED" && r.pnr) nav(`/booking/${r.pnr}`, { replace: true });
    });
  }, [user, id, load, nav]);

  useEffect(() => {
    if (b && forms.length === 0) setForms(b.seats.map(() => ({ firstName: "", lastName: "", age: "", gender: "Male" })));
  }, [b, forms.length]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const left = b ? b.holdUntil - now : 0;
  useEffect(() => {
    if (b?.status === "PENDING" && left <= 0 && phase === null) load();
  }, [left, b?.status, load, phase]);

  const al = b ? AIRLINE_MAP.get(b.flight.airline) : null;
  const pending = b?.status === "PENDING" && left > 0;

  const validate = () => {
    const e: Record<string, string> = {};
    forms.forEach((f, i) => {
      if (!f.firstName.trim()) e[`f${i}`] = "Required";
      if (!f.lastName.trim()) e[`l${i}`] = "Required";
      const a = Number(f.age);
      if (f.age === "" || !(a >= 0 && a <= 120)) e[`a${i}`] = "0–120";
    });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) e.email = "Valid email required";
    if (!/^\d{10}$/.test(contact.phone.replace(/\D/g, ""))) e.phone = "10-digit number";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const startPay = async () => {
    if (!b || !validate()) {
      toast("error", "Please complete the traveller details");
      return;
    }
    setCreating(true);
    try {
      const o = await api.createOrder(token, b.id, {
        passengers: forms.map((f) => ({ firstName: f.firstName, lastName: f.lastName, age: Number(f.age), gender: f.gender })),
        contact,
      });
      setOrder({ orderId: o.orderId, amount: o.amount / 100 });
      setPayOpen(true);
    } catch (e) {
      toast("error", "Could not create payment order", errMsg(e));
      await load();
    } finally {
      setCreating(false);
    }
  };

  const onResult = async (r: PayResult) => {
    if (!b) return;
    if (r.type === "dismissed") {
      setPayOpen(false);
      toast("info", "Payment window closed", "Your seats remain held until the timer ends.");
      return;
    }
    setPayOpen(false);
    if (r.type === "failed") {
      await api.reportPaymentFailure(token, b.id, r.reason);
      await load();
      toast("error", "Payment failed", "Seats released — no booking was created.");
      return;
    }
    setVerifyErr("");
    setPhase(0);
    await new Promise((x) => setTimeout(x, 700));
    setPhase(1);
    await new Promise((x) => setTimeout(x, 800));
    setPhase(2);
    try {
      const done = await api.verifyPayment(token, b.id, r.response, r.method);
      setPhase(3);
      await new Promise((x) => setTimeout(x, 1300));
      nav(`/booking/${done.pnr}?new=1`, { replace: true });
    } catch (e) {
      setVerifyErr(errMsg(e));
      await load();
    }
  };

  const grouped = useMemo(() => b?.fare.lines ?? [], [b]);

  if (err) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <XCircle className="mx-auto mb-4 text-rose-500" size={44} />
        <h2 className="font-display text-2xl font-bold">{err}</h2>
        <Link to="/trips" className="mt-5 inline-block font-semibold text-jade-700">Go to My Trips</Link>
      </div>
    );
  }
  if (!b) return <div className="mx-auto max-w-5xl space-y-4 px-6 py-12"><Skeleton className="h-28" /><Skeleton className="h-96" /></div>;

  const dead = b.status === "EXPIRED" || b.status === "FAILED" || b.status === "CANCELLED" || (b.status === "PENDING" && left <= 0 && phase === null);
  const retryUrl = `/flight/${b.flightId}/seats?pax=${b.seats.length}&cabin=${b.fare.lines[0]?.cabin ?? "ECONOMY"}`;

  return (
    <div className="min-h-screen bg-ink-50 pb-20">
      <div className="bg-gradient-to-r from-ink-950 to-ink-800 py-6 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <h1 className="font-display text-2xl font-extrabold">Passengers & payment</h1>
          <div className="flex items-center gap-2 text-xs font-semibold text-ink-200">
            <span className="text-jade-300">✓ Seats</span><span>→</span><span className="rounded-full bg-jade-500/20 px-3 py-1 text-jade-200">2 · Passengers</span><span>→</span><span>3 · Payment</span><span>→</span><span>4 · E-ticket</span>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6">
        {dead ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mx-auto max-w-xl rounded-3xl bg-white p-10 text-center shadow-xl ring-1 ring-ink-100">
            <div className={cn("mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full", b.status === "EXPIRED" || b.status === "PENDING" ? "bg-gold-100 text-gold-600" : "bg-rose-100 text-rose-600")}>
              {b.status === "EXPIRED" || b.status === "PENDING" ? <TimerOff size={38} /> : <XCircle size={38} />}
            </div>
            <StatusChip status={b.status === "PENDING" ? "EXPIRED" : b.status} />
            <h2 className="mt-4 font-display text-2xl font-extrabold">
              {b.status === "FAILED" ? "Payment failed — no booking created" : b.status === "CANCELLED" ? "This hold was released" : "Your 10-minute seat hold expired"}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-500">
              {b.failureReason ?? b.cancelReason ?? "The seats were released back to inventory and no booking or e-ticket was created."} Seat{b.seats.length > 1 ? "s" : ""} {b.seats.join(", ")} {b.seats.length > 1 ? "are" : "is"} available to other passengers again.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button onClick={() => nav(retryUrl)} icon={<ArrowRight size={16} />}>Retry with updated availability</Button>
              <Button variant="outline" onClick={() => nav("/")}>New search</Button>
            </div>
          </motion.div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
            <div className="space-y-6">
              {/* hold */}
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={cn("flex items-center gap-5 rounded-3xl p-5 ring-1", left < 120000 ? "bg-rose-50 ring-rose-200" : "bg-white ring-ink-100")}>
                <HoldRing left={left} />
                <div className="flex-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-ink-400">Seat hold · {b.seats.join(", ")}</div>
                  <div className={cn("font-display text-3xl font-extrabold tabular-nums", left < 120000 ? "text-rose-600" : "text-ink-900")}>{mmss(left)}</div>
                  <div className="text-xs text-ink-500">Complete payment before the timer ends or the seats are released.</div>
                </div>
                <StatusChip status="PENDING" />
              </motion.div>

              {/* passengers */}
              {forms.map((f, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.06 }} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                  <div className="mb-5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-jade-50 text-jade-700"><UserRound size={20} /></span>
                      <div>
                        <div className="font-display font-bold">Traveller {i + 1}</div>
                        <div className="text-xs text-ink-400">Enter name as on government ID</div>
                      </div>
                    </div>
                    <span className="rounded-lg bg-ink-900 px-3 py-1.5 font-mono text-sm font-bold text-white">Seat {b.seats[i]}</span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="First name" error={errors[`f${i}`]}><input className={inputCls} value={f.firstName} placeholder="e.g. Aarav" onChange={(e) => setForms(forms.map((x, j) => (j === i ? { ...x, firstName: e.target.value } : x)))} /></Field>
                    <Field label="Last name" error={errors[`l${i}`]}><input className={inputCls} value={f.lastName} placeholder="e.g. Sharma" onChange={(e) => setForms(forms.map((x, j) => (j === i ? { ...x, lastName: e.target.value } : x)))} /></Field>
                    <Field label="Age" error={errors[`a${i}`]}><input className={inputCls} inputMode="numeric" value={f.age} placeholder="Age" onChange={(e) => setForms(forms.map((x, j) => (j === i ? { ...x, age: e.target.value.replace(/\D/g, "").slice(0, 3) } : x)))} /></Field>
                    <Field label="Gender">
                      <div className="grid h-12 grid-cols-3 gap-1 rounded-xl bg-ink-50 p-1">
                        {(["Male", "Female", "Other"] as const).map((g) => (
                          <button key={g} onClick={() => setForms(forms.map((x, j) => (j === i ? { ...x, gender: g } : x)))} className={cn("rounded-lg text-xs font-bold transition", f.gender === g ? "bg-white text-jade-700 shadow" : "text-ink-500")}>{g}</button>
                        ))}
                      </div>
                    </Field>
                  </div>
                </motion.div>
              ))}

              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100">
                <div className="mb-5 font-display font-bold">Contact details</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Email" error={errors.email} hint="E-ticket is issued here"><input className={inputCls} type="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></Field>
                  <Field label="Mobile number" error={errors.phone}><input className={inputCls} inputMode="numeric" placeholder="10-digit number" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value.replace(/[^\d ]/g, "").slice(0, 12) })} /></Field>
                </div>
              </motion.div>
            </div>

            {/* summary */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
                <div className="bg-gradient-to-br from-ink-900 to-ink-700 p-5 text-white">
                  <div className="flex items-center gap-3">
                    {al && <AirlineLogo code={b.flight.airline} size={40} />}
                    <div>
                      <div className="font-display font-bold">{al?.name} · {b.flight.flightNo}</div>
                      <div className="text-xs text-ink-200">{fmtDate(b.flight.dep)} · {fmtDur(b.flight.duration)}</div>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <div><div className="font-display text-2xl font-extrabold">{fmtTime(b.flight.dep)}</div><div className="text-sm font-bold text-jade-200">{b.flight.from}</div></div>
                    <div className="h-px flex-1 bg-gradient-to-r from-transparent via-jade-300 to-transparent mx-4" />
                    <div className="text-right"><div className="font-display text-2xl font-extrabold">{fmtTime(b.flight.arr)}</div><div className="text-sm font-bold text-jade-200">{b.flight.to}</div></div>
                  </div>
                </div>
                <div className="space-y-3 p-5 text-sm">
                  <div className="text-xs font-bold uppercase tracking-wider text-ink-400">Fare summary</div>
                  {grouped.map((l) => (
                    <div key={l.seat} className="rounded-xl bg-ink-50 p-3">
                      <div className="mb-1.5 flex items-center justify-between font-semibold text-ink-800"><span>Seat {l.seat} · {l.cabin === "BUSINESS" ? "Business" : "Economy"}</span><span>{inr(l.total)}</span></div>
                      <div className="space-y-0.5 text-xs text-ink-500">
                        <div className="flex justify-between"><span>Base fare</span><span>{inr(l.base)}</span></div>
                        <div className="flex justify-between"><span>Taxes & GST (12%)</span><span>{inr(l.gst)}</span></div>
                        <div className="flex justify-between"><span>Airport & user development fee</span><span>{inr(l.fee)}</span></div>
                        {l.seatFee > 0 && <div className="flex justify-between"><span>Seat selection fee</span><span>{inr(l.seatFee)}</span></div>}
                      </div>
                    </div>
                  ))}
                  <div className="space-y-1.5 border-t border-dashed border-ink-200 pt-3 text-ink-600">
                    <div className="flex justify-between"><span>Base fare</span><span>{inr(b.fare.base)}</span></div>
                    <div className="flex justify-between"><span>Taxes & fees</span><span>{inr(b.fare.gst + b.fare.fees)}</span></div>
                    {b.fare.seatFees > 0 && <div className="flex justify-between"><span>Seat fees</span><span>{inr(b.fare.seatFees)}</span></div>}
                  </div>
                  <div className="flex items-end justify-between border-t border-ink-200 pt-3">
                    <span className="font-bold">Total payable</span>
                    <span className="font-display text-3xl font-extrabold text-jade-700">{inr(b.fare.total)}</span>
                  </div>
                  <Button size="lg" className="mt-2 w-full" loading={creating} disabled={!pending} onClick={startPay} icon={<Lock size={16} />}>Pay {inr(b.fare.total)} securely</Button>
                  <div className="flex items-start gap-2 rounded-xl bg-jade-50 p-3 text-xs leading-relaxed text-jade-800">
                    <ShieldCheck size={16} className="mt-0.5 shrink-0" />
                    A checkout success screen is not a booking confirmation. Your booking is confirmed — and your e-ticket issued — only after our server verifies the payment with the test gateway.
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      {order && <PaymentModal open={payOpen} amount={order.amount} orderId={order.orderId} onResult={onResult} />}

      {/* verification overlay */}
      <Modal open={phase !== null} onClose={() => {}} hideClose dismissable={false} maxWidth="max-w-md">
        <div className="p-8">
          <div className="mb-6 text-center">
            <div className={cn("mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full", verifyErr ? "bg-rose-100 text-rose-600" : phase === 3 ? "bg-jade-100 text-jade-600" : "bg-ink-100 text-ink-600")}>
              {verifyErr ? <AlertTriangle size={30} /> : phase === 3 ? <CheckCircle2 size={34} /> : <Hourglass size={28} className="animate-pulse" />}
            </div>
            <div className="font-display text-xl font-extrabold">{verifyErr ? "Booking not confirmed" : phase === 3 ? "Payment verified!" : "Verifying your payment…"}</div>
          </div>
          <div className="space-y-4">
            {PHASES.map((p, i) => {
              const done = phase !== null && (phase > i || (phase === 3 && i === 3));
              const active = phase === i && !verifyErr && !done;
              const failed = !!verifyErr && i === 2;
              return (
                <div key={p.t} className="flex gap-3">
                  <div className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition", failed ? "bg-rose-500 text-white" : done ? "bg-jade-600 text-white" : active ? "bg-gold-400 text-ink-950" : "bg-ink-100 text-ink-400")}>
                    {failed ? "!" : done ? <Check size={14} strokeWidth={3} /> : active ? <span className="h-2 w-2 animate-ping rounded-full bg-ink-950" /> : i + 1}
                  </div>
                  <div>
                    <div className={cn("text-sm font-semibold", done || active || failed ? "text-ink-900" : "text-ink-400")}>{p.t}</div>
                    <AnimatePresence>
                      {(done || active || failed) && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs text-ink-500">{p.d}</motion.div>}
                    </AnimatePresence>
                  </div>
                </div>
              );
            })}
          </div>
          {verifyErr && (
            <div className="mt-6">
              <div className="rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-700">{verifyErr}</div>
              <div className="mt-4 flex gap-3">
                <Button className="flex-1" onClick={() => { setPhase(null); setVerifyErr(""); }}>Okay</Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
