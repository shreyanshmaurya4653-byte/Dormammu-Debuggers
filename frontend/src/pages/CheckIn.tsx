import { Link, useParams } from "react-router-dom";
import { QrCode } from "lucide-react";
import { Button } from "../components/ui";

export default function CheckIn() {
  const { pnr } = useParams();
  return (
    <div className="mx-auto max-w-2xl px-6 py-20">
      <div className="rounded-3xl bg-white p-8 shadow-xl shadow-ink-900/8 ring-1 ring-ink-100">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-100 text-gold-700">
          <QrCode size={24} />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-ink-900">Web Check-In ({pnr})</h1>
        <p className="mt-2 text-sm text-ink-600">
          Web check-in and server-verified QR boarding passes are awaiting backend check-in integration (<code className="font-mono">POST /api/checkin/:pnr</code>).
        </p>
        <div className="mt-6">
          <Link to="/trips"><Button variant="outline">Back to My Trips</Button></Link>
        </div>
      </div>
    </div>
  );
}
