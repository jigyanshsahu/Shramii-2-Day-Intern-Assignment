# Shramii — Track B (Frontend: React + TypeScript)

A working slice of **Shramii**, a live delivery & logistics app with role-based dashboards (`CUSTOMER`, `ADMIN`, `AGENT`), JWT authentication, Razorpay test checkout simulation, and real-time GPS tracking over Socket.IO + Leaflet.

## Tech Stack

- **Frontend (`client/`):** React 18, TypeScript (strict, no `any`), Vite, Tailwind CSS, TanStack React Query, Zustand, React Hook Form + Zod, Leaflet (`react-leaflet`), Socket.IO Client
- **Mock Backend (`server/`):** Express, TypeScript, JSON file store (`server/data/db.json`), JWT (`jsonwebtoken`), BCrypt (`bcryptjs`), Socket.IO
- **Testing:** Vitest + React Testing Library, Playwright (E2E)

## Setup & Run

1. Copy `.env.example` to `.env`:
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
| **Customer** | `customer@shramii.com` | Place orders, Razorpay test checkout, track live map |
| **Admin** | `admin@shramii.com` | View all orders, search/filter, assign delivery agents |
| **Agent** | `agent@shramii.com` | View assigned orders, share live GPS, mark delivered |

## Tests

```bash
npm test
```

## What Is Done

- JWT Login & Signup with React Hook Form + Zod validation
- Role-based route protection (`ProtectedRoute`) & automatic `401` logout
- Customer, Admin, and Agent dashboards
- Live GPS tracking map with `react-leaflet` + Socket.IO (3s updates, auto-reconnect)
- Razorpay test checkout simulation (loading, success, and failure states)
- Vitest + React Testing Library unit/component tests + Playwright E2E spec

## AI Usage

AI assistance was used for scaffolding the Express mock backend, TypeScript interfaces, Tailwind dashboard layouts, and unit test boilerplate. Every file was reviewed for strict TypeScript compliance, proper Socket.IO cleanup, and React render optimization.
