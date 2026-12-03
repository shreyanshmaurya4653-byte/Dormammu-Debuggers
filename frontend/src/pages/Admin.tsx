import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Ban, IndianRupee, Landmark, LayoutDashboard, Plane, Plus, RefreshCw, Search, Ticket, Users } from "lucide-react";
import { AirlineLogo, Button, Field, Modal, Skeleton, StatusChip, inputCls } from "../components/ui";
import { useApp } from "../context/AppContext";
import { errMsg } from "../lib/api";
import { flightsApi, type AdminFlightItem } from "../lib/flights";
import { fmtDate, fmtTime, inr } from "../lib/format";
import { cn } from "../utils/cn";
import { adminApi, type AdminStats, type AdminBooking } from "../lib/admin";

type Tab = "FLIGHTS" | "OVERVIEW" | "BOOKINGS";

function FlightForm({
  open,
  onClose,
  airlines,
  routes,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  airlines: { id: string; code: string; name: string }[];
  routes: { id: string; label: string }[];
  onSaved: () => void;
}) {
  const { token, toast } = useApp();
  const [f, setF] = useState({
    flightNumber: "SC-901",
    airlineId: "",
    routeId: "",
    departureTime: "2026-12-10T09:00",
    arrivalTime: "2026-12-10T11:15",
    baseFare: "5200",
    taxes: "936",
    stops: "0",
    totalSeats: "120",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setErr("");
    setF((prev) => ({
      ...prev,
      airlineId: prev.airlineId || airlines[0]?.id || "",
      routeId: prev.routeId || routes[0]?.id || "",
    }));
  }, [open, airlines, routes]);

  const save = async () => {
    if (!token) return;
    setBusy(true);
    setErr("");
    try {
      await flightsApi.adminCreateFlight(token, {
        flightNumber: f.flightNumber,
        airlineId: f.airlineId,
        routeId: f.routeId,
        departureTime: new Date(f.departureTime).toISOString(),
        arrivalTime: new Date(f.arrivalTime).toISOString(),
        baseFare: Number(f.baseFare),
        taxes: Number(f.taxes),
        stops: Number(f.stops),
        totalSeats: Number(f.totalSeats),
      });
      toast("success", "Flight published", `${f.flightNumber} created with ${f.totalSeats} seats.`);
      onSaved();
      onClose();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const sel = inputCls + " appearance-none";

  return (
    <Modal open={open} onClose={onClose} maxWidth="max-w-2xl">
      <div className="p-7">
        <div className="mb-1 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-jade-50 text-jade-700">
            <Plus size={20} />
          </div>
          <div>
            <h3 className="font-display text-xl font-extrabold">Publish new flight</h3>
            <p className="text-sm text-ink-500">Creates a Flight record and consistent Seat inventory in Neon PostgreSQL.</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Flight Number">
            <input className={inputCls} value={f.flightNumber} onChange={(e) => setF({ ...f, flightNumber: e.target.value.toUpperCase() })} />
          </Field>
          <Field label="Airline">
            <select className={sel} value={f.airlineId} onChange={(e) => setF({ ...f, airlineId: e.target.value })}>
              {airlines.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Route">
            <select className={sel} value={f.routeId} onChange={(e) => setF({ ...f, routeId: e.target.value })}>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Total Seats">
            <input inputMode="numeric" className={inputCls} value={f.totalSeats} onChange={(e) => setF({ ...f, totalSeats: e.target.value.replace(/\D/g, "") })} />
          </Field>
          <Field label="Departure (Local)">
            <input type="datetime-local" className={inputCls} value={f.departureTime} onChange={(e) => setF({ ...f, departureTime: e.target.value })} />
          </Field>
          <Field label="Arrival (Local)">
            <input type="datetime-local" className={inputCls} value={f.arrivalTime} onChange={(e) => setF({ ...f, arrivalTime: e.target.value })} />
          </Field>
          <Field label="Base Fare (₹)">
            <input inputMode="numeric" className={inputCls} value={f.baseFare} onChange={(e) => setF({ ...f, baseFare: e.target.value.replace(/\D/g, "") })} />
          </Field>
          <Field label="Taxes (₹)">
            <input inputMode="numeric" className={inputCls} value={f.taxes} onChange={(e) => setF({ ...f, taxes: e.target.value.replace(/\D/g, "") })} />
          </Field>
        </div>

        {err && <div className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{err}</div>}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button loading={busy} onClick={save} disabled={!f.airlineId || !f.routeId}>Publish flight</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function Admin() {
  const { token, toast, user } = useApp();
  const [tab, setTab] = useState<Tab>("FLIGHTS");
  const [flights, setFlights] = useState<AdminFlightItem[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<AdminFlightItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [adminBookings, setAdminBookings] = useState<AdminBooking[] | null>(null);
  const [tabLoading, setTabLoading] = useState(false);
  const [tabError, setTabError] = useState("");
  const [bookingQuery, setBookingQuery] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(() => {
    if (!token) return;
    flightsApi
      .adminListFlights(token)
      .then((rows) => {
        setFlights(rows);
        setErr("");
      })
      .catch((e) => {
        const msg = errMsg(e);
        setErr(msg);
        toast("error", "Admin API error", msg);
      });
  }, [token, toast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!token || tab === "FLIGHTS") return;
    let active = true;
    setTabLoading(true); setTabError("");
    const request = tab === "OVERVIEW" ? adminApi.stats(token) : adminApi.bookings(token);
    request.then((data) => {
      if (!active) return;
      if (tab === "OVERVIEW") setStats(data as AdminStats);
      else setAdminBookings(data as AdminBooking[]);
    }).catch((e) => { if (active) setTabError(errMsg(e)); })
      .finally(() => { if (active) setTabLoading(false); });
    return () => { active = false; };
  }, [tab, token, refreshKey]);

  const visibleBookings = useMemo(() => {
    const q = bookingQuery.trim().toLowerCase();
    return (adminBookings ?? []).filter((b) => !q || [b.pnr,b.user?.email,b.user?.fullName,b.flight?.flightNumber,b.status].some((v) => String(v ?? "").toLowerCase().includes(q)));
  }, [adminBookings, bookingQuery]);

  const airlines = useMemo(() => {
    const map = new Map<string, { id: string; code: string; name: string }>();
    for (const f of flights ?? []) {
      map.set(f.airline.id, f.airline);
    }
    return Array.from(map.values());
  }, [flights]);

  const routes = useMemo(() => {
    const map = new Map<string, { id: string; label: string }>();
    for (const f of flights ?? []) {
      map.set(f.route.id, {
        id: f.route.id,
        label: `${f.route.originAirport.code} → ${f.route.destinationAirport.code} (${f.route.originAirport.city} to ${f.route.destinationAirport.city})`,
      });
    }
    return Array.from(map.values());
  }, [flights]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (flights ?? []).filter((f) => {
      if (!s) return true;
      return (
        f.flightNumber.toLowerCase().includes(s) ||
        f.airline.name.toLowerCase().includes(s) ||
        f.route.originAirport.code.toLowerCase().includes(s) ||
        f.route.destinationAirport.code.toLowerCase().includes(s)
      );
    });
  }, [flights, q]);

  const doCancel = async () => {
    if (!token || !cancelTarget) return;
    setBusy(true);
    try {
      await flightsApi.adminCancelFlight(token, cancelTarget.id);
      toast("info", "Flight cancelled", `${cancelTarget.flightNumber} marked CANCELLED.`);
      setCancelTarget(null);
      load();
    } catch (e) {
      toast("error", "Cancellation failed", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ink-50 pb-24">
      <div className="bg-gradient-to-r from-ink-950 via-ink-900 to-jade-900 pb-16 pt-10 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gold-300">
              <Landmark size={14} /> Role-based admin console · {user?.email}
            </div>
            <h1 className="mt-1 font-display text-3xl font-extrabold">Airline Operations</h1>
          </div>
          <Button onClick={() => setFormOpen(true)} icon={<Plus size={18} />}>
            Publish flight
          </Button>
        </div>

        <div className="mx-auto mt-6 flex max-w-7xl gap-2 px-4 sm:px-6">
          {(
            [
              ["FLIGHTS", "Flights", <Plane key="f" size={16} />],
              ["OVERVIEW", "Overview", <LayoutDashboard key="o" size={16} />],
              ["BOOKINGS", "Bookings", <Ticket key="b" size={16} />],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
                tab === id ? "bg-white text-ink-900 shadow-lg" : "bg-white/10 text-ink-200 hover:bg-white/20"
              )}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto -mt-8 max-w-7xl px-4 sm:px-6">
        {tab === "FLIGHTS" && (
          <div className="rounded-3xl bg-white p-6 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[240px] max-w-md">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
                <input
                  className={cn(inputCls, "pl-10")}
                  placeholder="Filter by flight #, airline, DEL, BOM..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
              <div className="text-sm font-semibold text-ink-500">{filtered.length} flights loaded</div>
            </div>

            {err && <div className="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{err}</div>}
            {!flights && !err && <Skeleton className="h-64 w-full" />}

            {flights && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-ink-100 text-xs font-bold uppercase tracking-wider text-ink-400">
                      <th className="py-3 pr-4">Flight</th>
                      <th className="py-3 pr-4">Route</th>
                      <th className="py-3 pr-4">Departure</th>
                      <th className="py-3 pr-4">Base Fare</th>
                      <th className="py-3 pr-4">Seats</th>
                      <th className="py-3 pr-4">Status</th>
                      <th className="py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {filtered.map((f) => (
                      <tr key={f.id} className="hover:bg-ink-50/60">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <AirlineLogo code={f.airline.code} size={36} />
                            <div>
                              <div className="font-bold text-ink-900">{f.flightNumber}</div>
                              <div className="text-xs text-ink-400">{f.airline.name}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-ink-800">
                          {f.route.originAirport.code} → {f.route.destinationAirport.code}
                        </td>
                        <td className="py-3.5 pr-4 text-ink-600">
                          {fmtDate(f.departureTime)} · {fmtTime(f.departureTime)}
                        </td>
                        <td className="py-3.5 pr-4 font-semibold text-ink-900">{inr(Number(f.baseFare))}</td>
                        <td className="py-3.5 pr-4 text-ink-600">
                          {f.availableSeats}/{f.totalSeats}
                        </td>
                        <td className="py-3.5 pr-4">
                          <StatusChip status={f.status} />
                        </td>
                        <td className="py-3.5 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={f.status === "CANCELLED"}
                            onClick={() => setCancelTarget(f)}
                            icon={<Ban size={14} />}
                          >
                            Cancel
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "OVERVIEW" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-5">
            <div className="flex justify-end"><Button size="sm" variant="outline" icon={<RefreshCw size={14}/>} loading={tabLoading} onClick={() => setRefreshKey((v) => v + 1)}>Refresh data</Button></div>
            {tabError && <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{tabError}</div>}
            {tabLoading && !stats ? <Skeleton className="h-52 w-full"/> : stats && <><div className="grid gap-4 sm:grid-cols-3">
              {[{label:"Paid revenue",value:inr(Number(stats.revenue)),icon:<IndianRupee/>},{label:"Confirmed bookings",value:stats.confirmedBookings.toLocaleString("en-IN"),icon:<Users/>},{label:"Total flights",value:stats.totalFlights.toLocaleString("en-IN"),icon:<Plane/>}].map(card=><div key={card.label} className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-ink-100"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-jade-50 text-jade-700">{card.icon}</div><div className="text-sm font-medium text-ink-500">{card.label}</div><div className="mt-1 font-display text-2xl font-extrabold text-ink-900">{card.value}</div></div>)}
            </div><div className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-ink-100"><h2 className="font-display text-xl font-bold">Popular flights</h2>{stats.popularFlights.length===0?<p className="mt-4 text-sm text-ink-500">No confirmed bookings are available yet.</p>:<div className="mt-4 divide-y divide-ink-100">{stats.popularFlights.map((item)=><div key={item.flightId} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><div className="font-bold">{item.flight?.flightNumber ?? "Flight"}</div><div className="text-sm text-ink-500">{item.flight?.route?.originAirport.code ?? "—"} → {item.flight?.route?.destinationAirport.code ?? "—"}</div></div><div className="text-sm font-semibold text-jade-700">{item.bookings} bookings</div></div>)}</div>}</div></>}
          </motion.div>
        )}

        {tab === "BOOKINGS" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-3xl bg-white p-6 shadow-xl ring-1 ring-ink-100">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display text-xl font-bold">Passenger bookings</h2><p className="text-sm text-ink-500">Latest bookings retrieved from Neon PostgreSQL.</p></div><div className="relative min-w-[220px] flex-1 sm:max-w-sm"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400"/><input className={cn(inputCls,"pl-9")} placeholder="Search PNR, passenger, flight..." value={bookingQuery} onChange={e=>setBookingQuery(e.target.value)}/></div></div>
            {tabError && <div className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{tabError}</div>}
            {tabLoading && !adminBookings ? <Skeleton className="h-56 w-full"/> : adminBookings && adminBookings.length===0 ? <div className="py-12 text-center text-sm text-ink-500">No bookings have been recorded yet.</div> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-ink-100 text-xs uppercase tracking-wider text-ink-400"><th className="py-3 pr-4">PNR / Date</th><th className="py-3 pr-4">Passenger / Account</th><th className="py-3 pr-4">Flight</th><th className="py-3 pr-4">Fare</th><th className="py-3 pr-4">Payment</th><th className="py-3">Status</th></tr></thead><tbody className="divide-y divide-ink-100">{visibleBookings.map(b=><tr key={b.id}><td className="py-3 pr-4"><div className="font-bold">{b.pnr}</div><div className="text-xs text-ink-400">{fmtDate(b.bookedAt)}</div></td><td className="py-3 pr-4"><div className="font-semibold">{b.user?.fullName || b.passengers?.map(p=>`${p.firstName} ${p.lastName}`).join(", ") || "—"}</div><div className="text-xs text-ink-400">{b.user?.email || ""}</div></td><td className="py-3 pr-4"><div className="font-semibold">{b.flight?.flightNumber || "—"}</div><div className="text-xs text-ink-500">{b.flight?.route?.originAirport.code || "—"} → {b.flight?.route?.destinationAirport.code || "—"}</div></td><td className="py-3 pr-4 font-semibold">{inr(Number(b.totalFare))}</td><td className="py-3 pr-4">{b.payments?.length ? b.payments.map(p=>p.status).join(", ") : "—"}</td><td className="py-3"><StatusChip status={b.status}/></td></tr>)}</tbody></table>{visibleBookings.length===0 && <p className="py-8 text-center text-sm text-ink-500">No bookings match your search.</p>}</div>}
          </motion.div>
        )}
      </div>

      <FlightForm open={formOpen} onClose={() => setFormOpen(false)} airlines={airlines} routes={routes} onSaved={load} />

      <Modal open={!!cancelTarget} onClose={() => setCancelTarget(null)}>
        <div className="p-7">
          <h3 className="font-display text-xl font-bold text-ink-900">Cancel flight {cancelTarget?.flightNumber}?</h3>
          <p className="mt-2 text-sm text-ink-500">
            This updates the flight status to <code className="font-mono">CANCELLED</code> in Neon PostgreSQL without deleting the flight record.
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep flight</Button>
            <Button variant="danger" loading={busy} onClick={doCancel}>Confirm cancel</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
