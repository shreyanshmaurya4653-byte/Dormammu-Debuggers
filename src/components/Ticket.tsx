import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { BadgeCheck, Copy, Plane, ShieldCheck } from "lucide-react";
import { AirlineLogo } from "./ui";
import { qrDataUrl, eticketPayload } from "../lib/pdf";
import { AIRLINE_MAP, AIRPORT_MAP } from "../lib/data";
import type { Booking, BoardingPass as BP } from "../lib/server";
import { dayDiff, fmtDate, fmtDur, fmtTime, inr } from "../lib/format";
import { useApp } from "../context/AppContext";

export function QR({ text, size = 140, dark }: { text: string; size?: number; dark?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let live = true;
    qrDataUrl(text, dark).then((s) => live && setSrc(s));
    return () => {
      live = false;
    };
  }, [text, dark]);
  return src ? <img src={src} width={size} height={size} alt="QR code" className="rounded-lg" /> : <div style={{ width: size, height: size }} className="skeleton" />;
}

function Barcode() {
  const bars = Array.from({ length: 46 }, (_, i) => 1 + ((i * 7 + (i % 5) * 3) % 4));
  return (
    <div className="flex h-10 items-end gap-[2px] opacity-70">
      {bars.map((w, i) => (
        <span key={i} className="block bg-ink-900" style={{ width: w, height: i % 9 === 0 ? "70%" : "100%" }} />
      ))}
    </div>
  );
}

export function ETicket({ b }: { b: Booking }) {
  const { toast } = useApp();
  const f = b.flight;
  const al = AIRLINE_MAP.get(f.airline)!;
  const plus = dayDiff(f.dep, f.arr);
  return (
    <motion.div initial={{ opacity: 0, y: 40, rotateX: 12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.8, type: "spring", damping: 20 }} className="relative overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-ink-900/15 ring-1 ring-ink-100">
      <div className="relative bg-gradient-to-br from-ink-950 via-ink-900 to-jade-900 p-6 text-white sm:p-8">
        <div className="grid-bg absolute inset-0 opacity-30" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AirlineLogo code={f.airline} size={46} />
            <div>
              <div className="font-display text-lg font-bold">{al.name}</div>
              <div className="text-xs text-ink-300">{f.flightNo} · {f.aircraft}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-gold-300">Booking reference (PNR)</div>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(b.pnr ?? "");
                toast("success", "PNR copied", b.pnr ?? "");
              }}
              className="group mt-1 flex items-center gap-2 font-mono text-4xl font-bold tracking-[0.15em] sm:text-5xl"
            >
              {b.pnr}
              <Copy size={16} className="opacity-40 transition group-hover:opacity-100" />
            </button>
          </div>
        </div>

        <div className="relative mt-8 flex items-center justify-between gap-4">
          <div>
            <div className="font-display text-5xl font-extrabold">{f.from}</div>
            <div className="text-sm text-ink-200">{AIRPORT_MAP.get(f.from)?.city}</div>
            <div className="mt-2 font-display text-2xl font-bold text-jade-200">{fmtTime(f.dep)}</div>
          </div>
          <div className="flex flex-1 flex-col items-center">
            <div className="text-xs font-semibold text-ink-300">{fmtDur(f.duration)}</div>
            <div className="relative my-2 h-px w-full bg-gradient-to-r from-transparent via-jade-300 to-transparent">
              <motion.span initial={{ left: "0%" }} animate={{ left: "92%" }} transition={{ duration: 2.2, delay: 0.6, ease: "easeInOut" }} className="absolute -top-3 text-gold-300">
                <Plane size={22} fill="currentColor" />
              </motion.span>
            </div>
            <div className="text-xs font-semibold text-ink-300">{f.stops ? `1 stop · ${f.via}` : "Non-stop"}</div>
          </div>
          <div className="text-right">
            <div className="font-display text-5xl font-extrabold">{f.to}</div>
            <div className="text-sm text-ink-200">{AIRPORT_MAP.get(f.to)?.city}</div>
            <div className="mt-2 font-display text-2xl font-bold text-jade-200">
              {fmtTime(f.arr)}
              {plus > 0 && <sup className="ml-1 text-xs text-gold-300">+{plus}</sup>}
            </div>
          </div>
        </div>
      </div>

      {/* perforation */}
      <div className="relative">
        <div className="absolute -left-4 -top-4 h-8 w-8 rounded-full bg-ink-50" />
        <div className="absolute -right-4 -top-4 h-8 w-8 rounded-full bg-ink-50" />
        <div className="mx-6 border-t-2 border-dashed border-ink-200" />
      </div>

      <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[1fr_auto]">
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ["Date", fmtDate(f.dep)],
              ["Terminal", f.terminal],
              ["Gate", `${f.gate} (tentative)`],
              ["Status", "CONFIRMED"],
            ].map(([l, v]) => (
              <div key={l}>
                <div className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{l}</div>
                <div className={"mt-0.5 font-display font-bold " + (l === "Status" ? "text-jade-600" : "text-ink-900")}>{v}</div>
              </div>
            ))}
          </div>

          <div>
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-ink-400">Passengers</div>
            <div className="overflow-hidden rounded-2xl ring-1 ring-ink-100">
              {b.passengers.map((p, i) => {
                const cabin = b.fare.lines.find((l) => l.seat === p.seat)?.cabin;
                return (
                  <div key={p.seat} className={"flex items-center justify-between px-4 py-3 " + (i % 2 ? "bg-ink-50/70" : "bg-white")}>
                    <div>
                      <div className="font-semibold uppercase text-ink-900">{p.firstName} {p.lastName}</div>
                      <div className="text-xs text-ink-400">{p.gender} · {p.age} yrs · {cabin === "BUSINESS" ? "Business" : "Economy"}</div>
                    </div>
                    <span className={"rounded-lg px-3 py-1.5 font-mono text-sm font-bold text-white " + (cabin === "BUSINESS" ? "bg-gold-500" : "bg-jade-600")}>{p.seat}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-jade-50 p-4">
            <div className="flex items-center gap-3 text-sm">
              <ShieldCheck className="text-jade-600" />
              <div>
                <div className="font-bold text-jade-800">Payment verified by server</div>
                <div className="font-mono text-[11px] text-jade-700">{b.payment?.paymentId} · {b.payment?.method}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-jade-700">Total paid</div>
              <div className="font-display text-2xl font-extrabold text-jade-800">{inr(b.fare.total)}</div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-between gap-4 md:border-l md:border-dashed md:border-ink-200 md:pl-8">
          <div className="rounded-2xl bg-white p-2 shadow-lg ring-1 ring-ink-100">
            <QR text={eticketPayload(b)} size={158} />
          </div>
          <div className="text-center text-xs text-ink-400">Scan at the airport<br />or save the PDF</div>
          <Barcode />
        </div>
      </div>
    </motion.div>
  );
}

export function BoardingPassCard({ b, p, index }: { b: Booking; p: BP; index: number }) {
  const f = b.flight;
  const biz = p.zone === "Priority";
  return (
    <motion.div
      initial={{ opacity: 0, y: 40, rotate: index % 2 ? 1.5 : -1.5 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ delay: index * 0.15, type: "spring", damping: 18 }}
      className="relative grid overflow-hidden rounded-[2rem] bg-ink-900 text-white shadow-2xl shadow-ink-900/30 md:grid-cols-[1fr_230px]"
    >
      <div className="relative p-6 sm:p-8">
        <div className="grid-bg absolute inset-0 opacity-20" />
        <div className="relative">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-jade-300"><BadgeCheck size={16} /> Boarding pass</div>
            <div className="text-sm font-semibold text-ink-200">{AIRLINE_MAP.get(f.airline)?.name} · {f.flightNo}</div>
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-ink-400">Passenger</div>
          <div className="font-display text-xl font-bold">{p.passenger}</div>
          <div className="mt-6 flex items-center justify-between">
            <div><div className="font-display text-5xl font-extrabold">{f.from}</div><div className="text-xs text-ink-300">{AIRPORT_MAP.get(f.from)?.city}</div></div>
            <div className="flex flex-1 items-center px-4"><div className="h-px flex-1 bg-gradient-to-r from-transparent via-jade-300 to-jade-300" /><Plane size={22} className="mx-1 rotate-0 text-gold-300" fill="currentColor" /></div>
            <div className="text-right"><div className="font-display text-5xl font-extrabold">{f.to}</div><div className="text-xs text-ink-300">{AIRPORT_MAP.get(f.to)?.city}</div></div>
          </div>
          <div className="mt-7 grid grid-cols-3 gap-4 sm:grid-cols-6">
            {[
              ["Date", fmtDate(f.dep)],
              ["Departs", fmtTime(f.dep)],
              ["Boarding", fmtTime(p.boardingTime)],
              ["Gate", p.gate],
              ["Seat", p.seat],
              ["Zone", p.zone],
            ].map(([l, v]) => (
              <div key={l}>
                <div className="text-[10px] font-bold uppercase tracking-wider text-ink-400">{l}</div>
                <div className={"font-display text-lg font-bold " + (l === "Gate" || l === "Seat" ? "text-gold-300" : "text-white")}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="relative flex flex-col items-center justify-center gap-3 border-t-2 border-dashed border-white/20 bg-white/[0.04] p-6 md:border-l-2 md:border-t-0">
        <div className="absolute -left-4 -top-4 hidden h-8 w-8 rounded-full bg-ink-50 md:block" />
        <div className="absolute -bottom-4 -left-4 hidden h-8 w-8 rounded-full bg-ink-50 md:block" />
        <div className="rounded-2xl bg-white p-2"><QR text={p.qr} size={150} dark="#000000" /></div>
        <div className="text-center text-[11px] font-semibold text-ink-300">PNR <span className="font-mono text-white">{b.pnr}</span> · SEQ {String(p.seq).padStart(3, "0")}</div>
        {biz && <span className="rounded-full bg-gold-400 px-3 py-1 text-[10px] font-extrabold text-ink-950">PRIORITY BOARDING</span>}
      </div>
    </motion.div>
  );
}
