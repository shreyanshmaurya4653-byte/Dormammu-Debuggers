import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import {
  Armchair,
  BarChart3,
  CalendarRange,
  CreditCard,
  Filter,
  Lock,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
  Timer,
  TrendingDown,
  Undo2,
} from "lucide-react";
import { DoubleBookingDemo } from "@/components/skybook/DoubleBookingDemo";
import { FareCalendar } from "@/components/skybook/FareCalendar";
import { HeroSky } from "@/components/skybook/HeroSky";
import { SearchForm } from "@/components/skybook/SearchForm";
import { AIRLINES, AIRPORTS, WINDOW_DAYS, airport, flightCount, windowDates } from "@/lib/skybook/data";
import { flightSearch } from "@/lib/skybook/search";
import { useSky, useToday } from "@/lib/skybook/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "SkyBook — Search, book and board without selling a seat twice" },
      {
        name: "description",
        content:
          "SkyBook is a flight search, booking and check-in platform: compare fares, pick seats, pay in test mode, get a PNR and e-ticket.",
      },
      { property: "og:title", content: "SkyBook — Flight Search, Booking & Check-in" },
      {
        property: "og:description",
        content: "Compare fares, pick seats, pay in test mode and receive a PNR and e-ticket. No seat is ever sold twice.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const JOURNEY = [
  ["Search", "Route · date · class", "Type a city like Delhi and SkyBook finds DEL."],
  ["Compare", "Filters · sort · fare", "Filter by airline, stops, time and price. Sort cheapest, fastest or earliest."],
  ["Select", "Seat map · cabin", "Pick from available, booked and selected seats. Business sits apart."],
  ["Book", "Passenger details", "Add each traveller and review base fare plus taxes."],
  ["Pay", "Sandbox checkout", "Pay through a gateway in test mode. No real money."],
  ["Verify", "Server checks payment", "A success screen is not a booking. The server verifies first."],
  ["Receive", "PNR · e-ticket", "Get a unique PNR and a downloadable e-ticket."],
  ["Manage", "My Trips · cancellation", "View trips, check in, cancel and follow your refund."],
] as const;

const FOUNDATION = [
  [Search, "Flight search", "Origin, destination, date, passengers and class with airport autocomplete."],
  [Filter, "Results and filters", "Airline, stops, departure time and price filters with three ways to sort."],
  [Armchair, "Seat selection", "An interactive seat map with Business seats shown separately."],
  [Lock, "No double-booking", "One seat can never be confirmed for two passengers."],
  [CreditCard, "Booking and test payment", "Confirmed only after the server verifies the payment."],
  [Ticket, "E-ticket and My Trips", "PNR, downloadable e-ticket, cancellation and refund status."],
  [ShieldCheck, "Admin and roles", "Passengers cannot open admin pages. Admins see all flights and bookings."],
] as const;

const VICTORY = [
  [BarChart3, "Airline dashboard", "Add and edit flights and fares. Load factor, route revenue, popular routes."],
  [TrendingDown, "Price insight", "Every fare is labelled Low, Typical or High for its route."],
  [CalendarRange, "Fare calendar", "The cheapest fare for each day in a calendar grid."],
  [QrCode, "Web check-in", "A boarding pass with QR code, seat and gate."],
  [Timer, "Seat hold", "Your seat is locked for 10 minutes during payment."],
  [Undo2, "Failed payment handling", "A failed payment releases the seat and creates no booking."],
] as const;

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.6, ease: "easeOut" },
} as const;

function Index() {
  const state = useSky();
  const today = useToday();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [calRoute, setCalRoute] = useState<[string, string]>(["DEL", "BOM"]);
  const dates = useMemo(() => (today ? windowDates(today) : []), [today]);
  const instances = useMemo(() => {
    if (!today) return null;
    let n = 0;
    for (const a of AIRPORTS) for (const b of AIRPORTS) if (a.code !== b.code) for (const d of dates) n += flightCount(a.code, b.code, d);
    return n;
  }, [today, dates]);

  const stats: [string, string][] = [
    [String(AIRPORTS.length), "Airports"],
    [String(AIRPORTS.length * (AIRPORTS.length - 1)), "Routes"],
    [String(AIRLINES.length), "Airlines"],
    [String(WINDOW_DAYS), "Days"],
    [instances === null ? "—" : instances.toLocaleString("en-IN"), "Flight instances"],
  ];
  const current = JOURNEY[step] ?? JOURNEY[0];

  return (
    <div>
      <section className="relative isolate">
        <HeroSky />
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="max-w-4xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 font-mono text-[11px] font-semibold tracking-[0.2em] text-primary">
              <Sparkles className="size-3.5" /> PROJECT AGAMOTTO · WEB-M3 · POWER OF STASIS
            </p>
            <h1 className="mt-6 text-5xl font-extrabold leading-[1.02] sm:text-7xl">
              Search, book and board, <span className="text-gradient">without ever selling a seat twice.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
              One connected passenger journey, from flight discovery to a verified booking, a PNR and a boarding pass.
            </p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="glass relative z-10 mt-10 rounded-[2rem] p-4 sm:p-5"
          >
            <SearchForm />
          </motion.div>
          <motion.dl
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4, duration: 0.8 }}
            className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-5"
          >
            {stats.map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-border bg-surface/50 px-4 py-4 text-center backdrop-blur">
                <dd className="font-display text-3xl font-bold text-primary">{value}</dd>
                <dt className="mt-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{label}</dt>
              </div>
            ))}
          </motion.dl>
        </div>
      </section>

      <motion.section {...reveal} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <p className="font-mono text-xs tracking-[0.25em] text-primary">THE SKYBOOK EXPERIENCE</p>
        <h2 className="mt-3 text-4xl font-bold sm:text-5xl">Eight steps, one journey</h2>
        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
          {JOURNEY.map(([title, sub], i) => (
            <button
              key={title}
              type="button"
              onClick={() => setStep(i)}
              onMouseEnter={() => setStep(i)}
              aria-pressed={step === i}
              className={cn(
                "relative rounded-2xl border p-4 text-left transition-all",
                step === i ? "glow border-primary/60 bg-primary/10" : "border-border bg-surface/50 hover:border-primary/30",
              )}
            >
              <span className={cn("font-mono text-xs", step === i ? "text-primary" : "text-muted-foreground")}>0{i + 1}</span>
              <span className="mt-2 block font-display text-lg font-bold">{title}</span>
              <span className="block text-xs text-muted-foreground">{sub}</span>
            </button>
          ))}
        </div>
        <motion.p
          key={step}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 rounded-2xl border border-border bg-surface/50 px-5 py-4 text-lg"
        >
          <span className="mr-3 font-mono text-sm text-primary">0{step + 1}</span>
          {current[2]}
        </motion.p>
      </motion.section>

      <motion.section {...reveal} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <p className="font-mono text-xs tracking-[0.25em] text-primary">THE CORE CHALLENGE</p>
        <h2 className="mt-3 max-w-3xl text-4xl font-bold sm:text-5xl">Two passengers. One seat. One winner.</h2>
        <p className="mt-4 max-w-2xl text-muted-foreground">
          A seat shown as available is only a view. At booking time the reservation is checked against the latest
          record, so the same seat can never be confirmed twice. Try it.
        </p>
        <div className="mt-8">
          <DoubleBookingDemo />
        </div>
      </motion.section>

      <motion.section {...reveal} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="font-mono text-xs tracking-[0.25em] text-primary">FARE CALENDAR</p>
            <h2 className="mt-3 text-4xl font-bold sm:text-5xl">Is today’s fare a good deal?</h2>
            <p className="mt-4 text-muted-foreground">
              See the cheapest fare for every day of the next {WINDOW_DAYS} days. Tap a day to see its flights.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {(
                [
                  ["DEL", "BOM"],
                  ["BLR", "DEL"],
                  ["BOM", "GOI"],
                  ["HYD", "CCU"],
                  ["MAA", "AMD"],
                ] as [string, string][]
              ).map(([a, b]) => (
                <button
                  key={a + b}
                  type="button"
                  aria-pressed={calRoute[0] === a && calRoute[1] === b}
                  onClick={() => setCalRoute([a, b])}
                  className={cn(
                    "rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
                    calRoute[0] === a && calRoute[1] === b
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface/60 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {airport(a).city} → {airport(b).city}
                </button>
              ))}
            </div>
          </div>
          <div className="glass rounded-[2rem] p-5 sm:p-6">
            {today ? (
              <FareCalendar
                key={calRoute.join("")}
                state={state}
                from={calRoute[0]}
                to={calRoute[1]}
                cabin="economy"
                dates={dates}
                onPick={(date) =>
                  void navigate({ to: "/flights", search: flightSearch({ from: calRoute[0], to: calRoute[1], date }) })
                }
              />
            ) : (
              <div className="h-80 animate-pulse rounded-2xl bg-muted/40" />
            )}
          </div>
        </div>
      </motion.section>

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-2">
          {(
            [
              ["FOUNDATIONAL SCOPE", "The complete journey", FOUNDATION, "text-primary", "bg-primary/12 text-primary"],
              ["ASCENDED MASTERY", "Victory-tier extras", VICTORY, "text-gold", "bg-gold/12 text-gold"],
            ] as const
          ).map(([eyebrow, title, items, tone, chip]) => (
            <motion.div key={eyebrow} {...reveal}>
              <p className={cn("font-mono text-xs tracking-[0.25em]", tone)}>{eyebrow}</p>
              <h2 className="mt-3 text-3xl font-bold sm:text-4xl">{title}</h2>
              <ul className="mt-6 grid gap-3">
                {items.map(([Icon, name, text], i) => (
                  <motion.li
                    key={name}
                    initial={{ opacity: 0, x: -16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.05 }}
                    className="flex gap-4 rounded-2xl border border-border bg-surface/50 p-4 transition-colors hover:border-primary/40"
                  >
                    <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", chip)}>
                      <Icon className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{name}</span>
                      <span className="block text-sm text-muted-foreground">{text}</span>
                    </span>
                  </motion.li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
