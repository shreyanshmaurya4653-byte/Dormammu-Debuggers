export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

const pad = (n: number) => String(n).padStart(2, "0");

export const fmtTime = (ms: number | string) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const fmtDur = (m: number) => `${Math.floor(m / 60)}h ${pad(m % 60)}m`;

export const toISODate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseISODate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const toDate = (ms: number | string) =>
  typeof ms === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ms) ? parseISODate(ms) : new Date(ms);

export const fmtDate = (ms: number | string) =>
  toDate(ms).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" });

export const fmtDateLong = (ms: number | string) =>
  toDate(ms).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const fmtDateTime = (ms: number | string) =>
  new Date(ms).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

export const dayDiff = (dep: number | string, arr: number | string) => {
  const a = new Date(dep);
  const b = new Date(arr);
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((db - da) / 86400000);
};

export const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
};

export const hoursUntil = (ms: number) => {
  const diff = ms - Date.now();
  if (diff <= 0) return "now";
  const h = Math.floor(diff / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  if (h >= 48) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return `${h}h ${m}m`;
};
