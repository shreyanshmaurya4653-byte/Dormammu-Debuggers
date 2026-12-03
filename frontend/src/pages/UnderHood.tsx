import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button, SectionHead } from "../components/ui";
import { useApp } from "../context/AppContext";
import { errMsg } from "../lib/api";
import { authApi, decodeJwtPayload } from "../lib/auth";
import { DATASET_STATS } from "../lib/data";
import { cn } from "../utils/cn";

function Arrow({ h = 36 }: { h?: number }) {
  return (
    <div className="flex justify-center" style={{ height: h }}>
      <div className="dashed-flow h-full w-[2px]" />
    </div>
  );
}

function Node({
  title,
  sub,
  tone = "jade",
  className,
}: {
  title: string;
  sub?: string;
  tone?: "jade" | "ink" | "gold" | "sky";
  className?: string;
}) {
  const t = {
    jade: "bg-jade-50 border-jade-300 text-ink-900",
    ink: "bg-ink-900 border-ink-900 text-white",
    gold: "bg-gold-50 border-gold-300 text-ink-900",
    sky: "bg-ink-50 border-ink-200 text-ink-900",
  }[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      whileHover={{ scale: 1.02 }}
      className={cn("rounded-2xl border-2 px-5 py-3.5 text-center shadow-sm", t, className)}
    >
      <div className="font-display text-sm font-extrabold uppercase tracking-wide">{title}</div>
      {sub && <div className={cn("mt-0.5 text-xs", tone === "ink" ? "text-ink-200" : "text-ink-500")}>{sub}</div>}
    </motion.div>
  );
}

const STACK = [
  ["Frontend", "React 19 + TypeScript + Vite + Tailwind CSS", "Responsive passenger and admin interfaces connected to the Express API."],
  ["Backend", "Node.js + Express", "REST APIs for authentication, airport/flight search, atomic seat locking, and admin flight operations."],
  ["Database & ORM", "Neon PostgreSQL + Prisma", "Authoritative relational schema with CHECK constraints and unique (flight_id, seat_number) keys."],
  ["Authentication", "JWT + bcryptjs", "Server-side password hashing, Bearer JWT verification, and DB-backed role checks."],
  ["Flight Data", "Neon Seeded Dataset", `${DATASET_STATS.flights.toLocaleString("en-IN")} flights across ${DATASET_STATS.routes} routes and ${DATASET_STATS.airports} Indian airports.`],
];

export default function UnderHood() {
  const { user, token } = useApp();
  const [adminResult, setAdminResult] = useState<{ status: number; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const decoded = useMemo(() => (token ? decodeJwtPayload(token) : null), [token]);

  const testAdmin = async () => {
    setBusy(true);
    try {
      if (!token) {
        setAdminResult({ status: 401, msg: "401 Unauthorized — Sign in first to send a Bearer JWT." });
      } else {
        await authApi.adminCheck(token);
        setAdminResult({ status: 200, msg: "200 OK — Backend verified ADMIN role from PostgreSQL." });
      }
    } catch (e) {
      setAdminResult({ status: 403, msg: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="bg-gradient-to-r from-ink-950 to-ink-800 pb-20 pt-12 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-jade-300">System architecture</div>
          <h1 className="mt-2 font-display text-4xl font-extrabold">Under the hood</h1>
          <p className="mt-2 max-w-2xl text-ink-200">
            How SkyBook connects React + Vite to Express, Prisma ORM, and Neon PostgreSQL with atomic seat locking and role-based access control.
          </p>
        </div>
      </div>

      <div className="mx-auto -mt-10 max-w-6xl space-y-12 px-4 sm:px-6">
        <div className="overflow-hidden rounded-[2rem] bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100 sm:p-10">
          <div className="mx-auto max-w-3xl">
            <Node className="mx-auto max-w-sm" title="Passenger / Airline Admin" />
            <Arrow />
            <Node className="mx-auto max-w-lg" title="React + Vite + Tailwind" sub="Auth • Airport Autocomplete • Flight Search • Seat Map • Admin" />
            <Arrow />
            <Node className="mx-auto max-w-2xl" title="Node.js + Express REST API" sub="JWT Verification • RBAC • Prisma Transactions" />
            <Arrow />
            <Node tone="ink" title="Neon PostgreSQL + Prisma" sub="Users • Airports • Airlines • Routes • Flights • Seats • Bookings • Payments • Refunds" />
          </div>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-ink-100 sm:p-8">
          <SectionHead eyebrow="JWT & RBAC" title="Live Auth Inspector" sub="Inspect your current JWT payload and test the backend admin authorization guard (/api/auth/admin-check)." />
          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl bg-ink-950 p-5 font-mono text-xs text-jade-200">
              <div className="mb-2 flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-wider text-ink-400">
                <KeyRound size={14} /> Current Session Payload
              </div>
              <pre className="overflow-x-auto">{decoded ? JSON.stringify(decoded, null, 2) : "Not signed in"}</pre>
            </div>
            <div className="flex flex-col justify-between rounded-2xl border border-ink-100 bg-ink-50 p-5">
              <div>
                <div className="text-sm font-bold text-ink-900">
                  Active user: {user ? `${user.fullName} (${user.role})` : "Guest"}
                </div>
                <p className="mt-1 text-xs text-ink-500">
                  Clicking below sends a real <code className="font-mono">GET /api/auth/admin-check</code> request to Express.
                </p>
                {adminResult && (
                  <div className={cn("mt-4 flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold", adminResult.status === 200 ? "bg-jade-100 text-jade-800" : "bg-rose-100 text-rose-700")}>
                    {adminResult.status === 200 ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
                    {adminResult.msg}
                  </div>
                )}
              </div>
              <Button className="mt-4 self-start" loading={busy} onClick={testAdmin}>
                Test /api/auth/admin-check
              </Button>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-ink-100">
          <div className="divide-y divide-ink-100">
            {STACK.map(([layer, tech, desc]) => (
              <div key={layer} className="grid gap-2 p-5 sm:grid-cols-[160px_260px_1fr] sm:items-center">
                <div className="text-xs font-bold uppercase tracking-wider text-jade-700">{layer}</div>
                <div className="font-display font-bold text-ink-900">{tech}</div>
                <div className="text-sm text-ink-500">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
