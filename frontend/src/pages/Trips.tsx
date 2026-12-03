import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, Download, Plane, RefreshCw, XCircle } from "lucide-react";
import { Button, Skeleton, StatusChip } from "../components/ui";
import { useApp } from "../context/AppContext";
import { bookingsApi, type BookingSummary } from "../lib/bookings";
import { API_BASE_URL, errMsg } from "../lib/api";
import { fmtDate, fmtTime, inr } from "../lib/format";

type Trip = BookingSummary & {
  flight?: { flightNumber: string; departureTime: string; arrivalTime: string; airline?: { name: string; code: string }; route?: { originAirport: { code: string; city: string }; destinationAirport: { code: string; city: string } } };
  passengers?: { id: string; firstName: string; lastName: string; seat?: { seatNumber: string } | null }[];
  payments?: { status: string; amount: number }[];
  refunds?: { status: string; amount: number }[];
};

async function downloadTicket(token: string, pnr: string) {
  const response = await fetch(`${API_BASE_URL}/bookings/${encodeURIComponent(pnr)}/ticket.pdf`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Ticket download failed (${response.status})`);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = `SkyBook-${pnr}.pdf`; a.click(); URL.revokeObjectURL(url);
}

export default function Trips() {
  const { user, token, toast } = useApp();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyPnr, setBusyPnr] = useState("");
  const load = useCallback(async () => {
    if (!token) { setLoading(false); return; }
    setLoading(true); setError("");
    try { setTrips(await bookingsApi.getMyBookings(token) as Trip[]); }
    catch (e) { setError(errMsg(e)); }
    finally { setLoading(false); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);

  const cancel = async (pnr: string) => {
    if (!token || !window.confirm(`Cancel booking ${pnr}?`)) return;
    setBusyPnr(pnr);
    try { await bookingsApi.cancelBooking(token, pnr, "Passenger cancellation"); toast("success", "Booking cancelled", `Booking ${pnr} has been cancelled. Refund initiation status is available below.`); await load(); }
    catch (e) { toast("error", "Cancellation failed", errMsg(e)); }
    finally { setBusyPnr(""); }
  };

  if (!user) return <div className="mx-auto max-w-2xl px-6 py-20"><div className="rounded-3xl bg-white p-8 shadow-xl ring-1 ring-ink-100"><Briefcase className="mb-4 text-jade-700" size={30}/><h1 className="font-display text-2xl font-extrabold">My Trips</h1><p className="mt-2 text-ink-600">Sign in to view your bookings and ticket details.</p><Link to="/auth?next=/trips" className="mt-6 inline-block"><Button>Sign in</Button></Link></div></div>;

  return <div className="mx-auto min-h-[70vh] max-w-6xl px-4 py-12 sm:px-6">
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-jade-700"><Briefcase size={15}/> Passenger dashboard</div><h1 className="font-display text-3xl font-extrabold text-ink-900">My Trips</h1><p className="mt-1 text-ink-500">Your bookings, tickets and refund updates.</p></div><Button variant="outline" icon={<RefreshCw size={16}/>} onClick={() => void load()} loading={loading}>Refresh</Button></div>
    {error && <div className="mb-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
    {loading ? <div className="space-y-4"><Skeleton className="h-40 w-full"/><Skeleton className="h-40 w-full"/></div> : trips.length === 0 ? <div className="rounded-3xl bg-white p-12 text-center shadow ring-1 ring-ink-100"><Plane className="mx-auto mb-3 text-jade-600" size={34}/><h2 className="font-display text-xl font-bold">No bookings yet</h2><p className="mt-2 text-sm text-ink-500">Your confirmed and pending bookings will appear here.</p><Link to="/" className="mt-5 inline-block"><Button>Search flights</Button></Link></div> : <div className="space-y-4">{trips.map((trip) => { const f=trip.flight; const paid=trip.payments?.some(p=>p.status==="CAPTURED"); const refundable=trip.refunds?.[0]; return <article key={trip.id} className="rounded-3xl bg-white p-5 shadow-lg shadow-ink-900/5 ring-1 ring-ink-100 sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-xs font-bold uppercase tracking-wider text-ink-400">PNR · {trip.pnr}</div><div className="mt-1 flex flex-wrap items-center gap-2"><StatusChip status={trip.status}/>{paid && <span className="text-xs font-semibold text-jade-700">Payment captured</span>}</div></div><div className="text-right"><div className="text-xs text-ink-400">Total fare</div><div className="font-display text-xl font-extrabold">{inr(Number(trip.totalFare))}</div></div></div>
      {f && <div className="mt-5 grid gap-4 rounded-2xl bg-ink-50 p-4 md:grid-cols-[1fr_auto_1fr]"><div><div className="text-xs text-ink-400">{f.route?.originAirport.city || f.route?.originAirport.code}</div><div className="font-display text-2xl font-extrabold">{f.route?.originAirport.code}</div><div className="text-sm text-ink-600">{fmtDate(f.departureTime)} · {fmtTime(f.departureTime)}</div></div><div className="flex items-center justify-center text-jade-600"><Plane size={22}/><span className="ml-2 text-xs text-ink-500">{f.airline?.name} · {f.flightNumber}</span></div><div className="md:text-right"><div className="text-xs text-ink-400">{f.route?.destinationAirport.city || f.route?.destinationAirport.code}</div><div className="font-display text-2xl font-extrabold">{f.route?.destinationAirport.code}</div><div className="text-sm text-ink-600">{fmtDate(f.arrivalTime)} · {fmtTime(f.arrivalTime)}</div></div></div>}
      {trip.passengers?.length ? <div className="mt-4"><div className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-400">Passengers</div><div className="flex flex-wrap gap-2">{trip.passengers.map(p=><span key={p.id} className="rounded-full bg-jade-50 px-3 py-1.5 text-xs font-semibold text-jade-800">{p.firstName} {p.lastName}{p.seat?.seatNumber ? ` · ${p.seat.seatNumber}` : ""}</span>)}</div></div> : null}
      {refundable && <p className="mt-3 text-sm text-ink-600">Refund: <strong>{refundable.status}</strong> · {inr(Number(refundable.amount))}</p>}
      <div className="mt-5 flex flex-wrap gap-2"><Link to={`/booking/${trip.pnr}`}><Button size="sm" variant="outline">View booking</Button></Link>{trip.status === "CONFIRMED" && <Button size="sm" variant="outline" icon={<Download size={14}/>} onClick={async()=>{try{if(token)await downloadTicket(token,trip.pnr)}catch(e){toast("error","Ticket unavailable",errMsg(e))}}}>Download ticket</Button>}{trip.status === "CONFIRMED" && <Button size="sm" variant="danger" icon={<XCircle size={14}/>} loading={busyPnr===trip.pnr} onClick={()=>void cancel(trip.pnr)}>Cancel booking</Button>}</div>
    </article>})}</div>}
  </div>;
}
