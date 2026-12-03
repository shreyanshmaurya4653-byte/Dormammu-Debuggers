# SkyBook

**A full-stack flight search, reservation and airline operations platform**  
Project Agamotto 2026 · WEB-M3

SkyBook is a flight-booking application built around a React frontend, an Express API and a PostgreSQL database managed with Prisma. It demonstrates the core passenger journey—from searching for flights and selecting seats to creating a booking, paying through Razorpay and retrieving an e-ticket—as well as airline-admin workflows.

> **Project status:** This is an actively developed academic/demo MVP. The repository includes backend APIs and frontend screens for the workflows below, but not every workflow has been verified end-to-end against a live Razorpay account and a shared PostgreSQL environment. Review the limitations section before presenting it as production-ready.

---

## Contents

- [Highlights](#highlights)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting started](#getting-started)
- [Environment configuration](#environment-configuration)
- [Database setup and sample data](#database-setup-and-sample-data)
- [Running SkyBook](#running-skybook)
- [Application pages](#application-pages)
- [API reference](#api-reference)
- [Testing and verification](#testing-and-verification)
- [Important business rules](#important-business-rules)
- [Known limitations](#known-limitations)
- [Security and deployment notes](#security-and-deployment-notes)
- [Troubleshooting](#troubleshooting)

## Highlights

### Passenger experience

- Register and sign in with password hashing and JWT authentication.
- Search flights by route and travel date, use airport autocomplete, and select a cabin class.
- Inspect flight details and seat availability.
- Temporarily lock seats before booking; locks expire after ten minutes.
- Create a booking with passenger and contact details.
- Create a Razorpay order and verify payment on the server before confirming a booking.
- View trips, retrieve a booking by PNR, request cancellation and download a PDF e-ticket.
- Complete web check-in during the configured check-in window and retrieve a QR boarding pass.
- View and respond to alternative-flight offers after a flight disruption.
- Browse a date-based fare calendar using currently available flight fares.

### Airline administration

- Bootstrap an initial administrator from environment variables.
- Restrict admin pages and APIs using role-based access control.
- Create, list and cancel flights.
- View booking records and passenger information.
- View summary statistics including captured revenue, confirmed bookings, flight count and popular flight instances.
- Offer alternative flights to passengers affected by a flight cancellation.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 7, React Router 7 |
| Styling and UI | Tailwind CSS 4, Framer Motion, Lucide React |
| Backend | Node.js, Express 4 |
| Database | PostgreSQL (Neon-compatible) |
| ORM and migrations | Prisma 6 |
| Authentication | JSON Web Tokens (JWT), bcryptjs |
| Payments | Razorpay Standard Checkout / server-side API |
| Ticketing | PDFKit, qrcode |
| Automated tests | Node.js test runner, Supertest |

## Architecture

```text
┌──────────────────────────────────────────────┐
│                 React + Vite                 │
│  Pages · Components · Auth Context · API     │
└──────────────────────┬───────────────────────┘
                       │ HTTP / JSON (/api)
                       ▼
┌──────────────────────────────────────────────┐
│                 Express API                  │
│ Auth · Flights · Seats · Bookings · Payments  │
│ Admin · Analytics · Check-in · Tickets        │
└──────────────────────┬───────────────────────┘
                       │ Prisma Client
                       ▼
┌──────────────────────────────────────────────┐
│              PostgreSQL / Neon               │
│ Users · Airports · Flights · Seats · Bookings │
│ Passengers · Payments · Refunds · Check-ins   │
│ Disruption offers · Fare snapshots           │
└──────────────────────────────────────────────┘

                 External service
                 └── Razorpay
```

During local development, Vite serves the frontend on port `5173` and proxies `/api` requests to the Express backend on port `4000`. The backend reads its configuration from the **root-level** `.env` file.

## Project structure

```text
skybook/
├── backend/
│   ├── src/
│   │   ├── middleware/       # Authentication and authorization
│   │   ├── routes/           # Express API route handlers
│   │   ├── utils/            # Shared backend utilities
│   │   ├── config.js         # Booking rules and feature flags
│   │   ├── db.js             # Prisma Client instance
│   │   └── index.js          # Express application and startup
│   └── tests/                # Auth, flight, seat and admin-bootstrap tests
├── data/
│   └── airports.csv          # Airport source data used by the seed utility
├── frontend/
│   ├── src/
│   │   ├── components/       # Shared UI components
│   │   ├── context/          # Application/authentication context
│   │   ├── lib/              # API clients and frontend utilities
│   │   ├── pages/            # Application screens
│   │   ├── App.tsx           # Frontend routes
│   │   └── index.css         # Global styles
│   ├── package.json
│   └── vite.config.ts        # Vite config and API proxy
├── prisma/
│   ├── migrations/           # Committed database migrations
│   ├── schema.prisma         # PostgreSQL data model
│   ├── seed.js               # Synthetic airport/airline/route/flight data
│   └── utils/                # Seed data parsing utilities
├── .env                      # Local secrets; create this file yourself
├── .gitignore
├── package.json              # Backend and root scripts
└── README.md
```

## Prerequisites

Install the following before setup:

- Node.js 20 LTS or a compatible current LTS release.
- npm (included with Node.js).
- A PostgreSQL database. Neon is supported; use a database/branch intended for development or testing.
- A Razorpay account and **test-mode** API keys to exercise payment flows.
- Git (optional, for version control).

Check your installed versions:

```bash
node --version
npm --version
```

## Getting started

Run commands from the repository root unless stated otherwise.

### 1. Get the source and install dependencies

```bash
npm install
npm --prefix frontend install
```

### 2. Create the root environment file

Create a file named `.env` in the project root (next to the root `package.json`). Use the template in [Environment configuration](#environment-configuration). Do not create a second database configuration in `frontend/` for the backend connection string.

### 3. Generate Prisma Client and validate the schema

```bash
npm run prisma:generate
npm run prisma:validate
```

### 4. Apply database migrations

For a fresh development database, review the SQL files under `prisma/migrations/`, then run:

```bash
npm run prisma:migrate:deploy
```

This applies committed migrations; it does not seed flight data. If the project's migrations have already been applied to your Neon database, do not run setup commands that reset or recreate the schema. **Never run `prisma migrate reset` against a database containing data you need.**

### 5. Seed synthetic flight data (if needed)

```bash
npm run prisma:seed
```

The seed utility creates/upserts airport, airline, route and scheduled-flight records and their seat inventory. It uses a deterministic schedule beginning **4 December 2026** and generates a 30-day schedule across its configured Indian routes. It is intended for demo/development data. Check the seed script and target database before running it; do not seed a production database unintentionally.

## Environment configuration

Create `.env` in the **repository root**. Example:

```dotenv
# Neon/PostgreSQL connection string
DATABASE_URL="postgresql://USER:PASSWORD@HOST/DB?sslmode=require"

# Generate a strong random secret (at least 32 characters)
JWT_SECRET="REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS"
JWT_EXPIRES_IN="7d"

# Backend
PORT=4000
FRONTEND_ORIGIN="http://localhost:5173"

# Initial administrator bootstrap
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="REPLACE_WITH_A_STRONG_UNIQUE_PASSWORD"
ADMIN_NAME="SkyBook Administrator"

# Razorpay TEST credentials; keep the secret server-side
RAZORPAY_KEY_ID="rzp_test_REPLACE_ME"
RAZORPAY_KEY_SECRET="REPLACE_ME"

# Application feature/configuration flag
DEMO_MODE=true
```

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma. |
| `JWT_SECRET` | Yes | Secret used to sign and verify authentication tokens; use a random value of 32+ characters. |
| `JWT_EXPIRES_IN` | No | JWT lifetime; defaults are controlled by the authentication implementation. |
| `PORT` | No | Express port; defaults to `4000`. |
| `FRONTEND_ORIGIN` | No | Comma-separated allowed frontend origins for CORS. Local Vite origins are allowed by default. |
| `ADMIN_EMAIL` | For bootstrap | Email for the initial administrator account. |
| `ADMIN_PASSWORD` | For bootstrap | Initial administrator password. |
| `ADMIN_NAME` | No | Display name for the bootstrapped administrator. |
| `RAZORPAY_KEY_ID` | For payments | Razorpay key ID; use test credentials during development. |
| `RAZORPAY_KEY_SECRET` | For payments | Razorpay secret used only by the backend for verification. |
| `DEMO_MODE` | No | Feature/configuration flag read by backend configuration. |

Generate a secret locally with Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Copy the generated value into `JWT_SECRET` in `.env`. Do not paste the secret into source code, screenshots, issues or commits. The backend explicitly loads the root `.env` file at startup.

The frontend API base defaults to `/api`, which is proxied by Vite to `http://localhost:4000`. If you need to override it, create `frontend/.env.local` with:

```dotenv
VITE_API_BASE_URL=/api
```

Never put `DATABASE_URL`, `JWT_SECRET` or `RAZORPAY_KEY_SECRET` in a `VITE_` variable. Vite exposes `VITE_` variables to browser code.

## Database setup and sample data

The Prisma datasource is PostgreSQL. Neon is a hosted PostgreSQL provider, so use the connection string for the intended Neon project and branch.

The schema includes these main entities:

| Entity | Purpose |
|---|---|
| `User` | Passenger/admin accounts and roles. |
| `Airport`, `Airline`, `Route` | Flight network reference data. |
| `Flight` | Scheduled flight instances, fares, status and seat counts. |
| `Seat` | Per-flight seat inventory and lock/booking state. |
| `Booking` | Reservation, PNR, fare and booking status. |
| `Passenger` | Passenger details and assigned seat. |
| `Payment`, `Refund` | Payment records and refund lifecycle records. |
| `CheckIn` | Check-in record and opaque boarding-pass token. |
| `DisruptionOffer` | Alternative-flight offer and passenger response. |
| `FareSnapshot` | Persistence foundation for fare observations. |

Useful database commands:

```bash
npm run prisma:validate
npm run prisma:format
npm run prisma:generate
npm run prisma:seed
```

`npm run prisma:migrate` runs `prisma migrate dev` and is intended for schema development. For applying already-committed migrations to a deployment database, use `npm run prisma:migrate:deploy` after reviewing the migration files.

## Running SkyBook

Open two terminals in the repository root.

**Terminal 1 — backend:**

```bash
npm run dev
```

The API starts at `http://localhost:4000`.

**Terminal 2 — frontend:**

```bash
npm --prefix frontend run dev
```

Open the Vite URL shown in the terminal, normally:

```text
http://localhost:5173
```

Check backend/database connectivity:

```text
GET http://localhost:4000/api/health
```

A successful response indicates the API can execute a database query. If the backend is running but the health endpoint returns `503`, check `DATABASE_URL`, Neon availability and network access.

## Application pages

| Route | Page | Purpose |
|---|---|---|
| `/` | Home | Flight search entry point. |
| `/search` | Search results | Matching flights and filters. |
| `/flight/:id/seats` | Seat selection | Seat map and temporary seat holds. |
| `/checkout/:id` | Checkout | Passenger details and booking/payment flow. |
| `/booking/:pnr` | Booking details | Booking confirmation/details. |
| `/trips` | My Trips | Signed-in passenger's bookings and actions. |
| `/checkin/:pnr` | Web check-in | Check-in and boarding-pass workflow. |
| `/auth` | Authentication | Registration and login. |
| `/calendar` | Fare calendar | Date-wise lowest currently available fares. |
| `/admin` | Airline Admin | Admin flight, overview and booking sections. |

The frontend uses shared API helpers in `frontend/src/lib/`. The admin overview, admin bookings, passenger trips and fare calendar screens call the corresponding API clients; actual content depends on database records, authentication/authorization and successful API responses.

## API reference

All endpoints are prefixed with `/api`. Protected endpoints require:

```http
Authorization: Bearer <JWT>
```

### Health

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Checks database connectivity. |

### Authentication

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Creates a passenger account. |
| `POST` | `/auth/login` | Public | Authenticates and returns a JWT. |
| `GET` | `/auth/me` | Signed-in | Returns the current user. |
| `GET` | `/auth/admin-check` | Admin | Checks admin authorization. |

### Airports and flights

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/airports` | Public | Lists airports. |
| `GET` | `/airports/search` | Public | Airport autocomplete/search. |
| `GET` | `/flights/search` | Public | Searches scheduled flights. |
| `GET` | `/flights/:id` | Public | Retrieves flight details. |

### Seats

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/flights/:id/seats` | Public | Retrieves seat map and availability. |
| `POST` | `/seats/lock` | Signed-in | Locks a seat temporarily. |
| `POST` | `/seats/release` | Signed-in | Releases a seat lock owned by the caller. |

### Bookings and payments

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/bookings` | Signed-in | Creates a pending booking from valid seat locks. |
| `GET` | `/bookings/my` | Signed-in | Lists the current user's bookings. |
| `GET` | `/bookings/:pnr` | Owner or admin | Retrieves a booking by PNR. |
| `POST` | `/bookings/:pnr/cancel` | Owner or admin | Cancels an eligible confirmed booking and records a refund request. |
| `POST` | `/payments/create-order` | Booking owner | Creates a Razorpay order for a pending booking. |
| `POST` | `/payments/verify` | Booking owner | Verifies Razorpay payment details server-side and confirms the booking. |
| `GET` | `/bookings/:pnr/ticket.pdf` | Booking owner | Downloads a PDF e-ticket for a confirmed, paid booking. |

### Check-in and disruption offers

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/checkin/:pnr` | Booking owner | Checks in passengers within the configured window. |
| `GET` | `/checkin/:pnr/boarding-pass` | Booking owner | Returns boarding-pass data and QR images after check-in. |
| `GET` | `/disruption-offers` | Signed-in | Lists the current user's alternative-flight offers. |
| `POST` | `/disruption-offers/:id/respond` | Offer owner | Accepts or rejects a pending offer. |

### Admin and fare calendar

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/admin/flights` | Admin | Lists flights for administration. |
| `POST` | `/admin/flights` | Admin | Creates a flight and its seat inventory. |
| `PATCH` | `/admin/flights/:id/cancel` | Admin | Cancels a flight and initiates disruption-offer handling. |
| `GET` | `/admin/stats` | Admin | Returns summary analytics. |
| `GET` | `/admin/bookings` | Admin | Lists recent bookings with related details. |
| `GET` | `/fare-calendar` | Public | Returns lowest currently available fare per date for a route/cabin. |

Fare calendar query example:

```text
GET /api/fare-calendar?origin=DEL&destination=BOM&from=2026-12-04&cabin=ECONOMY
```

Supported cabin values are `ECONOMY`, `PREMIUM_ECONOMY`, `BUSINESS` and `FIRST`.

## Testing and verification

Run the backend automated test suite:

```bash
npm test
```

Run individual suites:

```bash
npm run test:auth
npm run test:flights
npm run test:seats
npm run test:bootstrap
```

Build the frontend for production and run TypeScript checks:

```bash
npm --prefix frontend run build
```

The repository's automated tests use mocked Prisma behavior for the tested routes. A passing mocked test suite is not a substitute for integration testing with a separate non-production PostgreSQL database.

### Recommended manual end-to-end test

1. Confirm `GET /api/health` reports a connected database.
2. Register a passenger and sign in.
3. Search for a seeded route/date and open a flight.
4. Load its seat map and lock a seat.
5. Complete passenger details and create a pending booking.
6. Create a Razorpay test order and complete a test payment.
7. Verify payment and confirm the booking.
8. Open My Trips, retrieve the PNR and download the e-ticket.
9. Test check-in when the flight is inside the configured check-in window.
10. Sign in as an admin and verify the overview, bookings and flight-management sections.
11. In a test database, cancel a flight and exercise alternative-flight offers.

Do not use real customer data or production payment credentials during this test.

## Important business rules

- Passwords are stored as bcrypt hashes; plaintext passwords must never be stored.
- JWTs are signed and verified by the backend. The frontend must treat the token as a credential and send it as a bearer token to protected endpoints.
- Admin authorization is based on the user's database role, not a role supplied by the browser.
- Seat holds last **10 minutes**. A booking can only be created when its selected seats are actively locked by that user.
- Payment confirmation is based on server-side Razorpay signature and payment/order/amount/currency/status verification. A frontend success callback alone must not confirm a booking.
- Check-in opens **48 hours** before scheduled departure and closes **1 hour** before departure under the current backend configuration.
- The current cancellation rule creates a refund record for **90%** of the captured payment amount. This is a recorded refund request, not proof that money has been returned.
- Alternative-flight acceptance rechecks availability and assigns seats within a database transaction.
- Fare-calendar prices are derived from currently available flights. They are not historical prices or predictive recommendations.

## Known limitations

- **Refund processing:** Cancellation creates an `INITIATED` refund record. Calling Razorpay's refund API, handling asynchronous status changes and reconciling refund outcomes still need to be implemented and tested.
- **Fare intelligence:** The fare calendar aggregates current fares. Historical trend analysis and dependable Low / Typical / High classifications are not yet implemented.
- **Analytics:** Admin statistics provide basic counts, captured revenue and popular flight instances. Full airline BI, route-level load-factor trends and time-series reporting are outside the current implementation.
- **Payment integration testing:** Razorpay requires valid test keys and an end-to-end test. Do not assume payment works solely because the API routes exist.
- **Database concurrency testing:** Seat locking and alternative-flight allocation need integration tests against a shared PostgreSQL test database with concurrent requests.
- **Check-in and disruption workflows:** Validate edge cases, duplicate requests, timing boundaries and operational recovery before production use.
- **Deployment hardening:** Add production logging/monitoring, rate limiting, request validation review, webhook reconciliation and operational backups before exposing the application publicly.

## Security and deployment notes

- Never commit `.env`, database URLs, JWT secrets or Razorpay secrets. The repository `.gitignore` excludes environment files and dependency/build directories.
- If a secret is exposed in a ZIP, screenshot, terminal log or Git history, rotate it at the issuing provider and update the local environment.
- Use a dedicated development/test Neon branch. Back up important data before schema changes.
- Do not run `prisma migrate reset` against a database you want to preserve.
- Use Razorpay test keys locally; use live keys only after the payment flow and deployment controls have been reviewed.
- Configure `FRONTEND_ORIGIN` to the exact deployed frontend origin(s), and serve the application over HTTPS in production.
- Do not deploy the Vite development server as the production frontend. Build with `npm --prefix frontend run build` and serve the generated `frontend/dist` assets through an appropriate static host or web server.

## Troubleshooting

### `JWT_SECRET must be configured with at least 32 characters`

- Confirm the root `.env` contains `JWT_SECRET` with at least 32 characters.
- Make sure `.env` is in the repository root, not inside `frontend/`.
- Restart the backend after editing `.env`.
- To verify that Node can read the root `.env` without printing the secret:

  ```bash
  node -e "require('dotenv').config(); console.log('JWT_SECRET length:', (process.env.JWT_SECRET || '').length)"
  ```

### Prisma cannot connect to the database

- Check the Neon connection string and password in `DATABASE_URL`.
- Confirm the Neon project/branch is active and reachable from your network.
- Ensure the connection string includes the SSL options required by your provider.
- Run `npm run prisma:validate` and `npm run prisma:generate` after confirming the environment.

### Prisma Client generation fails on Windows with `EPERM`

- Stop the running backend and other Node processes using this project.
- Close terminals or editor processes that may be holding Prisma's query-engine file open.
- Retry `npm run prisma:generate` from a fresh terminal. If the file remains locked, restart Windows and retry.

### Frontend requests fail or return a proxy error

- Start the backend on port `4000` and the Vite frontend on port `5173`.
- Check that `frontend/vite.config.ts` still proxies `/api` to `http://localhost:4000`.
- Inspect the browser Network tab and backend terminal for the actual response/error.

### Admin page is forbidden or no admin account exists

- Confirm the signed-in user's database role is `ADMIN`.
- Configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the root `.env` before the first bootstrap.
- The bootstrap utility is designed not to promote an existing passenger account automatically. Do not rely on changing the role from the browser.

### Razorpay order creation is unavailable

- Confirm `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are valid Razorpay test credentials in the root `.env`.
- Restart the backend after changing them.
- Do not substitute a simulated frontend success for server-side payment verification.

---

## License and project use

This repository was prepared as an academic project for Project Agamotto 2026 (WEB-M3). Add the applicable license and third-party attribution notices before redistributing it publicly.
