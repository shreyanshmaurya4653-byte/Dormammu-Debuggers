import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, PlaneTakeoff } from "lucide-react";
import { AIRPORT_MAP, searchAirports } from "../lib/data";
import { cn } from "../utils/cn";

interface Props {
  label: string;
  value: string;
  onChange: (code: string) => void;
  icon?: "from" | "to";
  dark?: boolean;
}

export function AirportInput({ label, value, onChange, icon = "from" }: Props) {
  const ap = AIRPORT_MAP.get(value);
  const [focus, setFocus] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchAirports(q), [q]);

  useEffect(() => setHi(0), [q]);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setFocus(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const pick = (code: string) => {
    onChange(code);
    setFocus(false);
    setQ("");
    inputRef.current?.blur();
  };

  return (
    <div ref={ref} className="relative">
      <div
        className={cn(
          "group flex h-[76px] cursor-text flex-col justify-center rounded-2xl border bg-white px-4 transition",
          focus ? "border-jade-500 ring-4 ring-jade-500/15" : "border-ink-200 hover:border-ink-300"
        )}
        onClick={() => inputRef.current?.focus()}
      >
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-400">
          {icon === "from" ? <PlaneTakeoff size={12} /> : <MapPin size={12} />}
          {label}
        </span>
        <input
          ref={inputRef}
          value={focus ? q : ap ? `${ap.city}` : ""}
          placeholder={focus ? "City or airport code" : "Select airport"}
          onFocus={() => {
            setFocus(true);
            setQ("");
          }}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => Math.min(results.length - 1, h + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(0, h - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (results[hi]) pick(results[hi].code);
            } else if (e.key === "Escape") setFocus(false);
          }}
          className="w-full bg-transparent font-display text-xl font-bold text-ink-900 outline-none placeholder:text-base placeholder:font-medium placeholder:text-ink-300"
        />
        <span className="truncate text-xs text-ink-400">{ap ? `${ap.code} · ${ap.name}` : "Try “Delhi” → DEL"}</span>
      </div>

      <AnimatePresence>
        {focus && (
          <motion.ul
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="scroll-thin absolute left-0 right-0 top-full z-50 mt-2 max-h-72 min-w-[260px] overflow-y-auto rounded-2xl border border-ink-100 bg-white p-1.5 shadow-2xl shadow-ink-900/15"
          >
            {results.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-400">No airports match “{q}”</li>}
            {results.map((a, i) => (
              <li key={a.code}>
                <button
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(a.code);
                  }}
                  onMouseEnter={() => setHi(i)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition", hi === i ? "bg-jade-50" : "")}
                >
                  <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg bg-ink-900 font-mono text-sm font-bold text-white">{a.code}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink-900">{a.city}</span>
                    <span className="block truncate text-xs text-ink-400">{a.name}</span>
                  </span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
