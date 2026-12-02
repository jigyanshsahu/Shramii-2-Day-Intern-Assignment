# Shramii — Track B (Frontend: React + TypeScript)

A working slice of **Shramii**, a live delivery & logistics app with role-based dashboards (`CUSTOMER`, `ADMIN`, `AGENT`), JWT authentication, Stripe test checkout (interactive test-card modal + optional Stripe Checkout Session), and real-time GPS tracking over Socket.IO + Leaflet.

## Tech Stack

- **Frontend (`client/`):** React 18, TypeScript (strict, no `any`), Vite, Tailwind CSS, TanStack React Query, Zustand, React Hook Form + Zod, Leaflet (`react-leaflet`), Socket.IO Client
- **Mock Backend (`server/`):** Express, TypeScript, JSON file store (`server/data/db.json`), JWT (`jsonwebtoken`), BCrypt (`bcryptjs`), Socket.IO
- **Testing:** Vitest + React Testing Library, Playwright (E2E)

## Setup & Run

1. Copy `.env.example` to `.env` (and add your `VITE_CARTO_API_KEY` from `carto.com/basemaps/apikey` for map tiles):
   ```bash
   cp .env.example .env
   ```
2. Install all dependencies:
   ```bash
   npm run install:all
   ```
3. Start both mock server (`:4000`) and Vite client (`:5173`):
   ```bash
   npm run dev
   ```

## Demo Logins (Password: `Password123!`)

| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Customer** | `customer@shramii.com` | Place orders (text or map picker), Stripe test checkout, track live map |
| **Admin** | `admin@shramii.com` | View all orders, search/filter, assign paid orders to agents |
| **Agent** | `agent@shramii.com` | View assigned orders, share live GPS, mark delivered |

## Tests

```bash
npm test          # Vitest + React Testing Library unit/component tests
npm run test:e2e  # Playwright end-to-end test (requires dev servers running or Playwright webServer)
```

## What Is Done

- JWT Login & Signup with React Hook Form + Zod validation (public signup scoped to `CUSTOMER` / `AGENT`)
- Role-based route protection (`ProtectedRoute`), authenticated redirect from `/login`/`/signup`, and automatic `401` logout
- Customer, Admin, and Agent dashboards with loading and error states on all queries and mutations
- Order lifecycle enforcement (`CREATED → PAID → ASSIGNED → DELIVERED`)
- Authenticated Socket.IO live GPS tracking with `react-leaflet` (3s updates, ref-based marker glide, auto-reconnect)
- Interactive map picker (`LocationPickerMap`) for Pickup & Drop coordinates with reverse geocoding
- Stripe test checkout modal (`4242` success / `4000` decline test cards, loading, success, and failure states) + hosted Stripe Checkout Session support when `STRIPE_SECRET_KEY` is set
- Vitest + React Testing Library tests + Playwright E2E spec

## What Is Not Done (and Why)

- **Stripe Webhook Signature Verification:** Track B uses a mock Express backend, so when real Stripe keys are not provided, payment verification is simulated via `/api/orders/:id/pay` (and verified via Stripe's Checkout Session API when `STRIPE_SECRET_KEY` is configured) without live webhook endpoints.
- **Persistent SQL / MongoDB storage:** Per Track B guidelines, data is persisted in a local JSON file (`server/data/db.json`) instead of PostgreSQL/MongoDB.

## AI Usage

AI assistance was used for scaffolding the Express mock backend, TypeScript interfaces, Tailwind dashboard layouts, and unit test boilerplate. All generated code was reviewed and refined for strict TypeScript compliance, Socket.IO JWT authentication and cleanup, Leaflet ref-based animation optimization, and proper loading/error state handling.
