import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Banknote, Building2, CreditCard, FlaskConical, Landmark, Lock, ShieldCheck, Smartphone, X } from "lucide-react";
import { Button, Modal, Spinner } from "./ui";
import { TEST_CARDS, authorisePayment, type PaymentResponse } from "../lib/gateway";
import { inr } from "../lib/format";
import { cn } from "../utils/cn";

export type PayResult =
  | { type: "success"; response: PaymentResponse; method: string }
  | { type: "failed"; reason: string }
  | { type: "dismissed" };

type Method = "card" | "upi" | "netbanking";
const BANKS = ["State Bank", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak Bank", "Punjab National"];

const fmtCard = (v: string) => v.replace(/\D/g, "").slice(0, 16).replace(/(.{4})/g, "$1 ").trim();
const fmtExp = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};
const brand = (n: string) => (n.startsWith("4") ? "VISA" : /^5[1-5]/.test(n) ? "MASTERCARD" : /^3[47]/.test(n) ? "AMEX" : "CARD");

export function PaymentModal({ open, amount, orderId, onResult }: { open: boolean; amount: number; orderId: string; onResult: (r: PayResult) => void }) {
  const [method, setMethod] = useState<Method>("card");
  const [stage, setStage] = useState<"form" | "processing" | "bank" | "confirmClose">("form");
  const [card, setCard] = useState({ number: "", exp: "", cvv: "", name: "" });
  const [upi, setUpi] = useState("");
  const [bank, setBank] = useState("");
  const [err, setErr] = useState("");
  const [tamper, setTamper] = useState(false);
  const [dev, setDev] = useState(false);

  useEffect(() => {
    if (open) {
      setStage("form");
      setErr("");
      setTamper(false);
    }
  }, [open]);

  const finish = (ok: boolean, label: string, reason = "") => {
    setStage("processing");
    setTimeout(() => {
      if (ok) onResult({ type: "success", response: authorisePayment(orderId, { tamper }), method: label });
      else onResult({ type: "failed", reason });
    }, 1700);
  };

  const payCard = () => {
    const n = card.number.replace(/\s/g, "");
    if (n.length < 15) return setErr("Enter a valid card number.");
    const [mm, yy] = card.exp.split("/").map(Number);
    if (!mm || mm < 1 || mm > 12 || !yy || 2000 + yy < new Date().getFullYear()) return setErr("Enter a valid expiry date (MM/YY).");
    if (card.cvv.length < 3) return setErr("Enter the card CVV.");
    if (card.name.trim().length < 2) return setErr("Enter the name on card.");
    setErr("");
    if (n === "4000000000000002") return finish(false, "", "Card declined by issuing bank (sandbox test card).");
    if (n === "4000000000009995") return finish(false, "", "Insufficient funds (sandbox test card).");
    finish(true, `${brand(n)} •••• ${n.slice(-4)}`);
  };

  const payUpi = () => {
    if (!/^[\w.-]+@[\w]+$/.test(upi)) return setErr("Enter a valid UPI ID, e.g. success@razorpay");
    setErr("");
    if (upi.toLowerCase().startsWith("failure")) return finish(false, "", "UPI collect request was declined (sandbox VPA failure@razorpay).");
    finish(true, `UPI · ${upi}`);
  };

  const payBank = () => {
    if (!bank) return setErr("Select your bank.");
    setErr("");
    setStage("bank");
  };

  const methods: { k: Method; l: string; i: React.ReactNode }[] = [
    { k: "card", l: "Card", i: <CreditCard size={18} /> },
    { k: "upi", l: "UPI", i: <Smartphone size={18} /> },
    { k: "netbanking", l: "Netbanking", i: <Landmark size={18} /> },
  ];

  const close = () => setStage("confirmClose");

  return (
    <Modal open={open} onClose={close} hideClose maxWidth="max-w-3xl" dismissable={stage === "form"}>
      <div className="grid overflow-hidden rounded-3xl md:grid-cols-[250px_1fr]">
        {/* left */}
        <div className="relative overflow-hidden bg-gradient-to-br from-ink-950 via-ink-900 to-jade-900 p-6 text-white">
          <div className="grid-bg absolute inset-0 opacity-30" />
          <div className="relative">
            <div className="mb-8 inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-3 py-1 text-[10px] font-extrabold tracking-wider text-ink-950">
              <FlaskConical size={12} /> TEST MODE
            </div>
            <div className="text-xs font-semibold text-ink-300">Paying</div>
            <div className="font-display text-xl font-bold">SkyBook Sandbox</div>
            <div className="mt-6 text-xs font-semibold text-ink-300">Amount</div>
            <div className="font-display text-4xl font-extrabold">{inr(amount)}</div>
            <div className="mt-6 space-y-1 text-xs text-ink-300">
              <div>Order ID</div>
              <div className="break-all font-mono text-[11px] text-jade-200">{orderId}</div>
            </div>
            <div className="mt-8 flex items-start gap-2 rounded-xl bg-white/10 p-3 text-[11px] leading-relaxed text-ink-200">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-jade-300" />
              Razorpay standard checkout · Test Mode. No real money moves. Your booking is confirmed only after the server verifies this payment.
            </div>
          </div>
        </div>

        {/* right */}
        <div className="relative min-h-[470px] bg-white p-6">
          <AnimatePresence mode="wait">
            {stage === "processing" && (
              <motion.div key="p" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex h-full min-h-[420px] flex-col items-center justify-center text-center">
                <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
                  <span className="absolute inset-0 animate-ping rounded-full bg-jade-400/30" />
                  <Spinner className="h-12 w-12 text-jade-600" />
                </div>
                <div className="font-display text-xl font-bold">Authorising payment…</div>
                <p className="mt-2 max-w-xs text-sm text-ink-500">Talking to the sandbox gateway. Please don’t close this window.</p>
              </motion.div>
            )}

            {stage === "bank" && (
              <motion.div key="b" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex h-full min-h-[420px] flex-col items-center justify-center text-center">
                <Building2 size={42} className="mb-3 text-ink-700" />
                <div className="font-display text-xl font-bold">{bank} · Sandbox bank page</div>
                <p className="mt-2 max-w-xs text-sm text-ink-500">This is a mock bank page used in test mode. Choose the outcome of the payment.</p>
                <div className="mt-6 flex gap-3">
                  <Button onClick={() => finish(true, `Netbanking · ${bank}`)}>Success</Button>
                  <Button variant="danger" onClick={() => finish(false, "", `Netbanking payment failed at ${bank} (sandbox).`)}>Failure</Button>
                </div>
              </motion.div>
            )}

            {stage === "confirmClose" && (
              <motion.div key="c" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="flex h-full min-h-[420px] flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gold-100 text-gold-600"><X /></div>
                <div className="font-display text-xl font-bold">Cancel this payment?</div>
                <p className="mt-2 max-w-xs text-sm text-ink-500">Your seats stay held until the 10-minute timer runs out. You can retry anytime before that.</p>
                <div className="mt-6 flex gap-3">
                  <Button variant="outline" onClick={() => setStage("form")}>Resume payment</Button>
                  <Button variant="dark" onClick={() => onResult({ type: "dismissed" })}>Close</Button>
                </div>
              </motion.div>
            )}

            {stage === "form" && (
              <motion.div key="f" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="mb-5 flex items-center justify-between">
                  <div className="font-display text-lg font-bold">Select payment method</div>
                  <button onClick={close} className="rounded-full p-1.5 text-ink-400 hover:bg-ink-100"><X size={18} /></button>
                </div>
                <div className="mb-5 grid grid-cols-3 gap-2">
                  {methods.map((m) => (
                    <button key={m.k} onClick={() => { setMethod(m.k); setErr(""); }} className={cn("flex flex-col items-center gap-1.5 rounded-xl border-2 py-3 text-xs font-bold transition", method === m.k ? "border-jade-500 bg-jade-50 text-jade-800" : "border-ink-100 text-ink-600 hover:border-ink-300")}>
                      {m.i}
                      {m.l}
                    </button>
                  ))}
                </div>

                {method === "card" && (
                  <div className="space-y-3">
                    <div className="relative">
                      <input className="h-12 w-full rounded-xl border border-ink-200 px-4 pr-24 font-mono text-sm outline-none focus:border-jade-500 focus:ring-4 focus:ring-jade-500/15" placeholder="Card number" inputMode="numeric" value={card.number} onChange={(e) => setCard({ ...card, number: fmtCard(e.target.value) })} />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 rounded bg-ink-100 px-2 py-0.5 text-[10px] font-bold text-ink-600">{brand(card.number.replace(/\s/g, ""))}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <input className="h-12 rounded-xl border border-ink-200 px-4 font-mono text-sm outline-none focus:border-jade-500 focus:ring-4 focus:ring-jade-500/15" placeholder="MM/YY" inputMode="numeric" value={card.exp} onChange={(e) => setCard({ ...card, exp: fmtExp(e.target.value) })} />
                      <input className="h-12 rounded-xl border border-ink-200 px-4 font-mono text-sm outline-none focus:border-jade-500 focus:ring-4 focus:ring-jade-500/15" placeholder="CVV" inputMode="numeric" type="password" maxLength={4} value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, "") })} />
                    </div>
                    <input className="h-12 w-full rounded-xl border border-ink-200 px-4 text-sm outline-none focus:border-jade-500 focus:ring-4 focus:ring-jade-500/15" placeholder="Name on card" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />
                    <div className="rounded-xl bg-ink-50 p-3 text-xs text-ink-600">
                      <div className="mb-2 font-bold text-ink-800">Sandbox test cards (tap to fill)</div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          ["✓ Success", TEST_CARDS.success],
                          ["✓ Mastercard", TEST_CARDS.successMc],
                          ["✗ Declined", TEST_CARDS.declined],
                          ["✗ No funds", TEST_CARDS.insufficient],
                        ].map(([l, n]) => (
                          <button key={l} onClick={() => setCard({ number: n, exp: "12/34", cvv: "123", name: "Test Passenger" })} className={cn("rounded-lg border bg-white px-2.5 py-1 font-mono text-[11px] font-semibold transition hover:border-jade-400", l.startsWith("✗") ? "text-rose-600" : "text-jade-700")}>{l}</button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {method === "upi" && (
                  <div className="space-y-3">
                    <input className="h-12 w-full rounded-xl border border-ink-200 px-4 text-sm outline-none focus:border-jade-500 focus:ring-4 focus:ring-jade-500/15" placeholder="yourname@bank" value={upi} onChange={(e) => setUpi(e.target.value.trim())} />
                    <div className="rounded-xl bg-ink-50 p-3 text-xs text-ink-600">
                      <div className="mb-2 font-bold text-ink-800">Sandbox UPI IDs</div>
                      <div className="flex gap-1.5">
                        <button onClick={() => setUpi("success@razorpay")} className="rounded-lg border bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-jade-700">success@razorpay</button>
                        <button onClick={() => setUpi("failure@razorpay")} className="rounded-lg border bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-rose-600">failure@razorpay</button>
                      </div>
                    </div>
                  </div>
                )}

                {method === "netbanking" && (
                  <div className="grid grid-cols-2 gap-2">
                    {BANKS.map((b) => (
                      <button key={b} onClick={() => setBank(b)} className={cn("flex items-center gap-2 rounded-xl border-2 px-3 py-3 text-left text-sm font-semibold transition", bank === b ? "border-jade-500 bg-jade-50 text-jade-800" : "border-ink-100 text-ink-700 hover:border-ink-300")}>
                        <Banknote size={16} className="shrink-0" /> {b}
                      </button>
                    ))}
                  </div>
                )}

                {err && <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{err}</div>}

                <Button size="lg" className="mt-5 w-full" icon={<Lock size={16} />} onClick={method === "card" ? payCard : method === "upi" ? payUpi : payBank}>
                  Pay {inr(amount)}
                </Button>

                <button onClick={() => setDev((d) => !d)} className="mt-4 text-[11px] font-semibold text-ink-400 hover:text-ink-700">{dev ? "Hide" : "Show"} developer options</button>
                {dev && (
                  <label className="mt-2 flex cursor-pointer items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                    <input type="checkbox" checked={tamper} onChange={(e) => setTamper(e.target.checked)} />
                    Tamper with the payment signature (server must reject and NOT confirm the booking)
                  </label>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Modal>
  );
}
