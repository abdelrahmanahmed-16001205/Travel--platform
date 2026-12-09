# Travel Platform frontend

Next.js App Router frontend for the Travel Platform. It talks to the NestJS API
in `../backend` through the shared client in `src/lib/api.ts`.

## Requirements

- Node.js 20.19+
- The backend running on `http://localhost:3001` (see `../backend/.env.example`)

## Setup

```bash
npm ci
copy .env.example .env.local   # Windows
# cp .env.example .env.local   # macOS/Linux
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Yes | Backend API base, e.g. `http://localhost:3001/api` |
| `NEXT_PUBLIC_STRIPE_PK` | No | Stripe publishable key for the checkout form |

`NEXT_PUBLIC_*` values are baked in at build time, so restart (or rebuild) after
changing them.

## Scripts

```bash
npm run dev      # development server
npm run lint     # ESLint
npm run build    # production build
npm run start    # serve the production build
```

## Structure

```text
src/
├── app/          # App Router pages and layouts
├── components/   # shared UI (Navbar, SeatMap, ErrorBox, ConfirmDialog, ...)
├── context/      # authentication context
└── lib/          # API client, flight/hotel/itinerary helpers
```

The UI follows one design system: `rounded-2xl border border-slate-200 bg-white
p-6 shadow-sm`, `blue-600` accents and the shared `animate-fade-in` transition.
