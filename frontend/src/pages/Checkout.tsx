import { Link, useParams } from "react-router-dom";
import { CreditCard, LockKeyhole } from "lucide-react";
import { Button } from "../components/ui";

export default function Checkout() {
  const { id } = useParams();

  return (
    <div className="mx-auto max-w-2xl px-6 py-20">
      <div className="rounded-3xl bg-white p-8 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
          <CreditCard size={24} />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-ink-900">Checkout & Payment Pending</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-600">
          Your seat locks are managed by the PostgreSQL backend, but booking creation (<code className="font-mono">POST /api/bookings</code>) and server-side Razorpay order verification (<code className="font-mono">POST /api/payments/create-order</code>, <code className="font-mono">POST /api/payments/verify</code>) are awaiting backend integration in Phases 5 & 6.
        </p>
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-ink-50 px-4 py-3 text-xs text-ink-600">
          <LockKeyhole size={15} className="shrink-0 text-jade-600" />
          No fake booking confirmations, PNRs, or browser-only payment verifications are generated.
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          {id && (
            <Link to={`/flight/${id}/seats`}>
              <Button variant="outline">Back to seat map</Button>
            </Link>
          )}
          <Link to="/">
            <Button>Back to flight search</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
