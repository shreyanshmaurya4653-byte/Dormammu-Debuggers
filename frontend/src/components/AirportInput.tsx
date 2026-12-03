import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, PlaneTakeoff } from "lucide-react";
import { flightsApi, type AirportItem } from "../lib/flights";
import { cn } from "../utils/cn";

interface Props {
  label: string;
  value: string;
  onChange: (code: string) => void;
  icon?: "from" | "to";
  dark?: boolean;
}

let cachedAirports: AirportItem[] | null = null;

export function AirportInput({ label, value, onChange, icon = "from" }: Props) {
  const [airports, setAirports] = useState<AirportItem[]>(cachedAirports || []);
  const [results, setResults] = useState<AirportItem[]>(cachedAirports || []);
  const [focus, setFocus] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cachedAirports) return;
    let active = true;
    flightsApi
      .listAirports()
      .then((rows) => {
        if (!active) return;
        cachedAirports = rows;
        setAirports(rows);
        setResults(rows);
      })
      .catch(() => {
        if (active) setErr("Unable to load airports");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!focus) return;
    const trimmed = q.trim();
    if (!trimmed) {
      setResults(airports);
      setErr("");
      return;
    }
    let active = true;
    setLoading(true);
    const t = setTimeout(() => {
      flightsApi
        .searchAirports(trimmed)
        .then((rows) => {
          if (!active) return;
          setResults(rows);
          setErr("");
        })
        .catch(() => {
          if (active) setErr("Search failed");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [q, focus, airports]);

  const ap = airports.find((a) => a.code === value);

  useEffect(() => setHi(0), [q, results.length]);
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
          value={focus ? q : ap ? ap.city : value || ""}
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
        <span className="truncate text-xs text-ink-400">
          {ap ? `${ap.code} · ${ap.name}` : value ? `${value}` : "Try “Delhi” → DEL"}
        </span>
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
            {loading && <li className="px-4 py-4 text-center text-xs text-ink-400">Searching airports…</li>}
            {!loading && err && <li className="px-4 py-4 text-center text-xs text-rose-600">{err}</li>}
            {!loading && !err && results.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-ink-400">No airports match “{q}”</li>
            )}
            {!loading &&
              !err &&
              results.map((a, i) => (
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
