import { Link, useParams } from "react-router-dom";
import { Ticket } from "lucide-react";
import { Button } from "../components/ui";

export default function BookingPage() {
  const { pnr } = useParams();
  return (
    <div className="mx-auto max-w-2xl px-6 py-20">
      <div className="rounded-3xl bg-white p-8 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-jade-100 text-jade-700">
          <Ticket size={24} />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-ink-900">Booking Details ({pnr})</h1>
        <p className="mt-2 text-sm text-ink-600">
          Booking retrieval, cancellation, refund tracking, and PDF e-tickets are awaiting Phase 5 backend endpoints (<code className="font-mono">GET /api/bookings/:pnr</code>).
        </p>
        <div className="mt-6">
          <Link to="/trips"><Button variant="outline">Back to My Trips</Button></Link>
        </div>
      </div>
    </div>
  );
}
