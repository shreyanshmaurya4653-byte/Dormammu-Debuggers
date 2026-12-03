import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown, LayoutDashboard, LogOut, Menu, Plane, ShieldCheck, Ticket, Workflow, X } from "lucide-react";
import { Logo } from "./ui";
import { useApp } from "../context/AppContext";
import { cn } from "../utils/cn";

export function Layout() {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 12);
    h();
    window.addEventListener("scroll", h);
    return () => window.removeEventListener("scroll", h);
  }, []);
  useEffect(() => {
    setOpen(false);
    setMenu(false);
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  const links = [
    { to: "/", label: "Flights", icon: <Plane size={16} />, end: true },
    { to: "/calendar", label: "Fare Calendar", icon: <CalendarDays size={16} /> },
    { to: "/trips", label: "My Trips", icon: <Ticket size={16} /> },
    { to: "/how-it-works", label: "Under the Hood", icon: <Workflow size={16} /> },
    ...(user?.role === "ADMIN" ? [{ to: "/admin", label: "Airline Admin", icon: <LayoutDashboard size={16} /> }] : []),
  ];

  return (
    <div className="flex min-h-screen flex-col">
      <div className="no-print relative z-50 flex items-center justify-center gap-2 bg-ink-950 px-4 py-1.5 text-center text-[11px] font-semibold tracking-wide text-gold-200">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-400" />
        </span>
        SANDBOX MODE · All flights, bookings & payments are simulated — no real money is collected
      </div>

      <header
        className={cn(
          "no-print sticky top-0 z-40 transition-all duration-300",
          scrolled ? "border-b border-ink-100 bg-white/85 shadow-sm backdrop-blur-xl" : "border-b border-transparent bg-white/70 backdrop-blur-md"
        )}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cn("relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors", isActive ? "text-jade-700" : "text-ink-600 hover:text-ink-900")
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-jade-50" transition={{ type: "spring", damping: 28, stiffness: 340 }} />}
                    <span className="relative z-10 flex items-center gap-2">
                      {l.icon}
                      {l.label}
                    </span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="relative">
                <button
                  onClick={() => setMenu((m) => !m)}
                  className="flex items-center gap-2.5 rounded-full border border-ink-100 bg-white py-1.5 pl-1.5 pr-3 shadow-sm transition hover:border-jade-300"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-jade-400 to-ink-800 text-sm font-bold text-white">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden text-left sm:block">
                    <span className="block max-w-28 truncate text-sm font-semibold leading-tight text-ink-900">{user.name}</span>
                    <span className={cn("block text-[10px] font-bold tracking-wider", user.role === "ADMIN" ? "text-gold-600" : "text-jade-600")}>{user.role}</span>
                  </span>
                  <ChevronDown size={14} className="text-ink-400" />
                </button>
                <AnimatePresence>
                  {menu && (
                    <motion.div
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-ink-100 bg-white p-1.5 shadow-2xl"
                    >
                      <div className="px-3 py-2.5">
                        <div className="truncate text-sm font-semibold">{user.name}</div>
                        <div className="truncate text-xs text-ink-400">{user.email}</div>
                      </div>
                      <button onClick={() => nav("/trips")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
                        <Ticket size={16} /> My Trips
                      </button>
                      {user.role === "ADMIN" && (
                        <button onClick={() => nav("/admin")} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-50">
                          <ShieldCheck size={16} /> Admin console
                        </button>
                      )}
                      <button
                        onClick={() => {
                          logout();
                          nav("/");
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
                      >
                        <LogOut size={16} /> Sign out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <>
                <Link to="/auth" className="hidden rounded-xl px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-ink-100 sm:block">
                  Sign in
                </Link>
                <Link
                  to="/auth?mode=register"
                  className="rounded-xl bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-ink-900/20 transition hover:bg-ink-800"
                >
                  Get started
                </Link>
              </>
            )}
            <button className="rounded-lg p-2 text-ink-700 hover:bg-ink-100 lg:hidden" onClick={() => setOpen((o) => !o)}>
              {open ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        <AnimatePresence>
          {open && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-ink-100 bg-white lg:hidden">
              <div className="flex flex-col gap-1 p-3">
                {links.map((l) => (
                  <NavLink
                    key={l.to}
                    to={l.to}
                    end={l.end}
                    className={({ isActive }) => cn("flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold", isActive ? "bg-jade-50 text-jade-700" : "text-ink-700")}
                  >
                    {l.icon}
                    {l.label}
                  </NavLink>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="no-print relative overflow-hidden bg-ink-950 text-ink-300">
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-6 py-14 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo light />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-300">
              Search, book and board — without ever selling a seat twice. A connected passenger journey from flight discovery to a verified booking, built on a transactional seat inventory.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-3.5 py-1.5 text-xs font-semibold text-gold-200">
              <ShieldCheck size={14} /> Payments run in sandbox / test mode only
            </div>
          </div>
          <div>
            <div className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-white">Explore</div>
            <div className="flex flex-col gap-2.5 text-sm">
              <Link to="/" className="hover:text-white">Flight search</Link>
              <Link to="/calendar" className="hover:text-white">Fare calendar</Link>
              <Link to="/trips" className="hover:text-white">My trips</Link>
              <Link to="/how-it-works" className="hover:text-white">Under the hood</Link>
            </div>
          </div>
          <div>
            <div className="mb-4 text-xs font-bold uppercase tracking-[0.18em] text-white">Demo access</div>
            <div className="space-y-2 text-sm">
              <div><span className="text-ink-400">Passenger</span><br /><span className="font-mono text-xs text-ink-200">passenger@skybook.demo</span></div>
              <div><span className="text-ink-400">Airline admin</span><br /><span className="font-mono text-xs text-ink-200">admin@skybook.demo</span></div>
            </div>
          </div>
        </div>
        <div className="relative border-t border-white/10 px-6 py-5 text-center text-xs text-ink-400">
          DORMAMMU DEBUGGERS · SKYBOOK · WEB-M3 · MNNIT Allahabad · All airlines, fares and bookings are simulated.
        </div>
      </footer>
    </div>
  );
}
