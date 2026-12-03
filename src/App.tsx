import { HashRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { ShieldAlert } from "lucide-react";
import { AppProvider, useApp } from "./context/AppContext";
import { Layout } from "./components/Layout";
import Home from "./pages/Home";
import Results from "./pages/Results";
import Seats from "./pages/Seats";
import Checkout from "./pages/Checkout";
import BookingPage from "./pages/Booking";
import Trips from "./pages/Trips";
import CheckIn from "./pages/CheckIn";
import Auth from "./pages/Auth";
import CalendarPage from "./pages/CalendarPage";
import Admin from "./pages/Admin";
import UnderHood from "./pages/UnderHood";

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  const loc = useLocation();
  if (!user) return <Navigate to={`/auth?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (user.role !== "ADMIN")
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-28 text-center">
        <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 10 }} className="mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-rose-100 text-rose-600">
          <ShieldAlert size={48} />
        </motion.div>
        <div className="font-mono text-sm font-bold text-rose-500">403 · FORBIDDEN</div>
        <h1 className="mt-2 font-display text-3xl font-extrabold">Airline admin access only</h1>
        <p className="mt-3 text-ink-500">You’re signed in as a passenger. Admin pages and APIs are protected by role-based access control — passengers cannot open them.</p>
        <Link to="/" className="mt-7 rounded-xl bg-ink-900 px-6 py-3 text-sm font-bold text-white">Back to flights</Link>
      </div>
    );
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-6 py-28 text-center">
      <div className="font-display text-8xl font-extrabold text-gradient">404</div>
      <h1 className="mt-2 font-display text-2xl font-bold">This flight path doesn’t exist</h1>
      <Link to="/" className="mt-6 inline-block rounded-xl bg-jade-600 px-6 py-3 text-sm font-bold text-white">Return to home</Link>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/search" element={<Results />} />
            <Route path="/flight/:id/seats" element={<Seats />} />
            <Route path="/checkout/:id" element={<Checkout />} />
            <Route path="/booking/:pnr" element={<BookingPage />} />
            <Route path="/trips" element={<Trips />} />
            <Route path="/checkin/:pnr" element={<CheckIn />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/how-it-works" element={<UnderHood />} />
            <Route path="/admin" element={<RequireAdmin><Admin /></RequireAdmin>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </AppProvider>
  );
}
