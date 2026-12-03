import { useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useInView } from "framer-motion";
import { Loader2, Minus, TrendingDown, TrendingUp, X } from "lucide-react";
import { cn } from "../utils/cn";
import { AIRLINE_MAP, type InsightLabel } from "../lib/data";

/* ---------- Button ---------- */
type Variant = "primary" | "gold" | "dark" | "ghost" | "outline" | "danger";
interface BtnProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart"> {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
}
const variants: Record<Variant, string> = {
  primary: "bg-gradient-to-b from-jade-500 to-jade-700 text-white shadow-lg shadow-jade-700/25 hover:from-jade-400 hover:to-jade-600",
  gold: "bg-gradient-to-b from-gold-300 to-gold-500 text-ink-950 shadow-lg shadow-gold-500/30 hover:from-gold-200 hover:to-gold-400",
  dark: "bg-ink-900 text-white hover:bg-ink-800 shadow-lg shadow-ink-900/20",
  ghost: "bg-transparent text-ink-700 hover:bg-ink-100",
  outline: "border border-ink-200 bg-white text-ink-800 hover:border-jade-400 hover:text-jade-700",
  danger: "bg-rose-600 text-white hover:bg-rose-500 shadow-lg shadow-rose-600/20",
};
const sizes = { sm: "h-9 px-3.5 text-sm gap-1.5", md: "h-11 px-5 text-sm gap-2", lg: "h-14 px-7 text-base gap-2.5" };

export function Button({ variant = "primary", size = "md", loading, icon, children, className, disabled, ...rest }: BtnProps) {
  return (
    <motion.button
      whileTap={{ scale: disabled || loading ? 1 : 0.96 }}
      whileHover={{ y: disabled || loading ? 0 : -1 }}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        sizes[size],
        className
      )}
      {...(rest as object)}
    >
      {loading ? <Loader2 className="animate-spin" size={18} /> : icon}
      {children}
    </motion.button>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  children,
  maxWidth = "max-w-lg",
  hideClose,
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
  hideClose?: boolean;
  dismissable?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && dismissable && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose, dismissable]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-ink-950/60 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && dismissable && onClose()}
        >
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className={cn("relative my-auto w-full rounded-3xl bg-white shadow-2xl", maxWidth)}
          >
            {!hideClose && (
              <button onClick={onClose} className="absolute right-4 top-4 z-10 rounded-full p-1.5 text-ink-400 hover:bg-ink-100 hover:text-ink-800">
                <X size={18} />
              </button>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- small visuals ---------- */
export function AirlineLogo({ code, size = 44 }: { code: string; size?: number }) {
  const a = AIRLINE_MAP.get(code);
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-2xl font-display font-bold text-white shadow-md"
      style={{ width: size, height: size, background: `linear-gradient(135deg, ${a?.color ?? "#334"}, ${a?.color ?? "#334"}bb)`, fontSize: size * 0.34 }}
    >
      {code}
    </div>
  );
}

export function InsightBadge({ label, pct, compact }: { label: InsightLabel; pct?: number; compact?: boolean }) {
  const cfg = {
    LOW: { c: "bg-jade-100 text-jade-800 ring-jade-200", i: <TrendingDown size={13} />, t: "Low fare" },
    TYPICAL: { c: "bg-ink-100 text-ink-700 ring-ink-200", i: <Minus size={13} />, t: "Typical fare" },
    HIGH: { c: "bg-gold-100 text-gold-600 ring-gold-200", i: <TrendingUp size={13} />, t: "High fare" },
  }[label];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1", cfg.c)}>
      {cfg.i}
      {cfg.t}
      {!compact && pct !== undefined && pct !== 0 && <span className="font-medium opacity-80">· {Math.abs(pct)}% {pct < 0 ? "below" : "above"} avg</span>}
    </span>
  );
}

export function StatusChip({ status }: { status: string }) {
  const m: Record<string, string> = {
    CONFIRMED: "bg-jade-100 text-jade-800 ring-jade-200",
    SCHEDULED: "bg-jade-100 text-jade-800 ring-jade-200",
    BOARDING: "bg-jade-100 text-jade-800 ring-jade-200",
    IN_AIR: "bg-jade-100 text-jade-800 ring-jade-200",
    LANDED: "bg-ink-100 text-ink-700 ring-ink-200",
    DELAYED: "bg-gold-100 text-gold-600 ring-gold-200",
    PENDING: "bg-gold-100 text-gold-600 ring-gold-200",
    CANCELLED: "bg-rose-50 text-rose-700 ring-rose-200",
    FAILED: "bg-rose-50 text-rose-700 ring-rose-200",
    REFUNDED: "bg-ink-100 text-ink-600 ring-ink-200",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wider ring-1", m[status] ?? "bg-ink-100 text-ink-700 ring-ink-200")}>
      <span className={cn("h-1.5 w-1.5 rounded-full bg-current", status === "PENDING" && "animate-pulse")} />
      {status}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-xl", className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("animate-spin", className)} />;
}

export function Logo({ light, size = 36 }: { light?: boolean; size?: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="relative flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-jade-400 via-jade-600 to-ink-800 shadow-lg shadow-jade-700/30"
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 13.2 21 4l-4.8 16.2-4.6-6.1-4.1 3.4.2-5.1z" fill="rgba(255,255,255,.2)" />
          <path d="M11.6 14.1 21 4" />
        </svg>
        <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-gold-400 blur-[2px]" />
      </div>
      <span className={cn("font-display text-xl font-extrabold tracking-tight", light ? "text-white" : "text-ink-900")}>
        Sky<span className={light ? "text-gold-300" : "text-jade-600"}>Book</span>
      </span>
    </div>
  );
}

/* ---------- numbers ---------- */
export function CountUp({ to, pad, suffix = "", prefix = "", duration = 1.6 }: { to: number; pad?: number; suffix?: string; prefix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const c = animate(0, to, { duration, ease: "easeOut", onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [inView, to, duration]);
  return (
    <span ref={ref}>
      {prefix}
      {pad ? String(v).padStart(pad, "0") : v.toLocaleString("en-IN")}
      {suffix}
    </span>
  );
}

export function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const [v, setV] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const c = animate(prev.current, value, { duration: 0.5, ease: "easeOut", onUpdate: (x) => setV(x) });
    prev.current = value;
    return () => c.stop();
  }, [value]);
  return <>{format(v)}</>;
}

export function Confetti({ pieces = 70 }: { pieces?: number }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 6000);
    return () => clearTimeout(t);
  }, []);
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        dur: 2.6 + Math.random() * 2.4,
        color: ["#1b9677", "#e9bb45", "#6fcaae", "#174560", "#f0cf6a", "#fff"][i % 6],
        size: 6 + Math.random() * 8,
        round: Math.random() > 0.5,
      })),
    [pieces]
  );
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[95] overflow-hidden">
      {items.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * (p.round ? 1 : 0.5),
            background: p.color,
            borderRadius: p.round ? "50%" : 2,
            animation: `confetti ${p.dur}s ${p.delay}s cubic-bezier(.2,.6,.4,1) forwards`,
            opacity: 0,
          }}
        />
      ))}
    </div>
  );
}

export function SectionHead({ eyebrow, title, sub, light, center }: { eyebrow?: string; title: ReactNode; sub?: ReactNode; light?: boolean; center?: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6 }}
      className={cn("mb-10 max-w-2xl", center && "mx-auto text-center")}
    >
      {eyebrow && (
        <div className={cn("mb-3 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em]", light ? "text-gold-300" : "text-jade-600")}>
          <span className={cn("h-px w-8", light ? "bg-gold-300" : "bg-jade-500")} />
          {eyebrow}
        </div>
      )}
      <h2 className={cn("font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl", light ? "text-white" : "text-ink-900")}>{title}</h2>
      {sub && <p className={cn("mt-3 text-base leading-relaxed", light ? "text-ink-200" : "text-ink-500")}>{sub}</p>}
    </motion.div>
  );
}

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; error?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-500">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-xs font-medium text-rose-600">{error}</span> : hint ? <span className="mt-1 block text-xs text-ink-400">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  "h-12 w-full rounded-xl border border-ink-200 bg-white px-4 text-sm font-medium text-ink-900 outline-none transition placeholder:text-ink-300 focus:border-jade-500 focus:ring-4 focus:ring-jade-500/15";
