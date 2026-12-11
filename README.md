# Travel Planning and Booking Platform

**Software Project I - Winter 2026 - Milestone 2 (Full Stack)**

A travel platform that combines flight booking, hotel booking, itinerary planning,
budgeting, community posts and moderation in one system. The project ships a
NestJS REST API with MongoDB persistence and a Next.js App Router frontend.

![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![Swagger](https://img.shields.io/badge/OpenAPI-Swagger-85EA2D?logo=swagger&logoColor=black)
![Status](https://img.shields.io/badge/Milestone%202-Complete-success)

---

## 1. Scope

Milestone 2 delivers the **full stack**:

- MongoDB schemas and relationships for all domain entities
- Feature-based NestJS modules, controllers, services and DTOs
- Authentication, authorization, ownership checks and role-based access control
- Full REST API documented in Swagger UI
- Booking, inventory, payment, refund, itinerary, budgeting, blog and moderation logic
- Server-side validation, consistent error responses, filtering, sorting and pagination
- In-app notifications and administrative audit logging
- Next.js frontend for travellers, moderators and administrators
- All optional section-12 bonus features

---

## 2. Architecture

The project follows **Model-View-Controller (MVC)**:

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Model | MongoDB Atlas or local MongoDB + Mongoose | Schemas, relationships, persistence, atomic updates |
| Controller | NestJS | HTTP routing, DTO validation, guards, REST responses |
| View | Next.js App Router + Tailwind CSS | Public pages, booking flows, dashboards |

Backend modules:

```text
auth, users, admin, airlines, flights, flight-bookings,
hotels, hotel-bookings, reviews, payments, bookings,
itineraries, posts, notifications, reports, favourites,
exchange-rates, uploads, mail, reference-data, common, config
```

Cross-cutting infrastructure lives in `backend/src/common`: JWT/guards, role
decorators, current-user decorator, uniform exception filter, and `runAtomic()`
for topology-aware transactions.

The frontend uses a shared API client (`frontend/src/lib/api.ts`), an
authentication context, role-aware route protection and reusable UI components
(`ErrorBox`, `SuccessBox`, `Loading`, `EmptyState`, `ConfirmDialog`,
`FavouriteButton`, `SeatMap`).

---

## 3. Repository layout

```text
Travel--platform/
├── backend/
│   ├── src/                 # NestJS feature modules
│   ├── test/                # unit + e2e tests
│   ├── seed-data/           # reference CSV datasets
│   ├── package.json
│   ├── tsconfig.json
│   ├── nest-cli.json
│   ├── jest.config.ts
│   └── .env.example
├── frontend/
│   ├── src/app/             # Next.js App Router pages
│   ├── src/components/      # shared UI components
│   ├── src/context/         # authentication context
│   ├── src/lib/             # API client, domain helpers
│   ├── package.json
│   ├── next.config.ts
│   └── .env.example
├── docs/
│   ├── requirements/
│   └── api/
├── AI_PROMPTS.txt           # mandatory AI usage log (section 11)
├── .env.example
├── .gitignore
└── README.md
```

---

## 4. Branches and workflow

Long-lived branches:

| Branch | Purpose |
| --- | --- |
| `main` | Stable milestone/release versions only |
| `develop` | Integration branch for completed work |

Rules (section 10):

1. Never develop directly on `main`.
2. Create short-lived branches from `develop`:
   ```bash
   git checkout develop
   git pull origin develop
   git checkout -b feature/<REQ-ID>-<description>
   ```
3. Use Conventional Commits, e.g.
   ```text
   feat(flights): add round-trip search
   fix(hotels): prevent double booking
   docs(api): document booking endpoints
   ```
4. Open a pull request into `develop`, reference requirement IDs, and obtain review.
5. At the milestone, open exactly one PR: `develop -> main`.

Team members: Abdel (leader), Mariam, Yahia, Hawary, Yassin, Marwan, Hagar.

---

## 5. Quick start

Requirements: Node.js 20.19+, npm, and the team's shared MongoDB Atlas database
for final evaluation. A local MongoDB instance may be used only for development.

### Backend

```bash
git clone https://github.com/abdelrahmanahmed-16001205/Travel--platform.git
cd Travel--platform/backend
npm ci
copy .env.example .env      # Windows
# cp .env.example .env      # macOS/Linux
```

Fill in `.env`, then:

```bash
npm run start:dev
```

- API base URL: `http://localhost:3001/api`
- Swagger UI: `http://localhost:3001/api/docs`
- OpenAPI JSON: `http://localhost:3001/api/docs-json`

Start the server from the `backend/` directory so `seed-data/airports.csv` is found.

### Four-laptop evaluation setup

Each laptop runs both applications locally. Configure `backend/.env` on all four
to use the same Atlas `MONGODB_URI`, `JWT_SECRET`, and `JWT_REFRESH_SECRET`.
Configure `frontend/.env.local` with
`NEXT_PUBLIC_API_URL=http://localhost:3001/api`, then build/restart the frontend.
Use a separate seeded account on each device. The detailed topology, seed/reset
commands, evidence, and known limits are in
[`docs/EVALUATION_RUNBOOK.md`](docs/EVALUATION_RUNBOOK.md).

Seed the evaluation records from `backend/` with
`npm run seed:evaluation -- --date YYYY-MM-DD`. This is an upsert. To clear and
rebuild the evaluation dataset, explicitly run
`npm run seed:evaluation:reset -- --date YYYY-MM-DD`; do not use reset against
data that must be retained.

### Frontend

```bash
cd Travel--platform/frontend
npm ci
copy .env.example .env.local   # Windows
# cp .env.example .env.local   # macOS/Linux
npm run dev
```

- App URL: `http://localhost:3000`
- `NEXT_PUBLIC_API_URL` must point at the running backend, e.g.
  `http://localhost:3001/api`.

Production build:

```bash
npm run build
npm run start
```

---

## 6. Environment variables

### Backend (`backend/.env`)

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB Atlas or local connection string |
| `JWT_SECRET` | Yes | 32+ random characters |
| `JWT_REFRESH_SECRET` | Yes | 32+ random characters, different from `JWT_SECRET` |
| `NODE_ENV` | No | `development` by default; `production` enables secure cookies |
| `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` | No | Seeds the first admin if none exists |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | No | Stripe test mode. Without them the app uses sandbox payments outside production (and returns 503 in production) |
| `FXRATES_API_KEY` | No | Free FXRatesAPI endpoints work without it; read only by backend |
| `DEMO_AUTO_FLIGHTS` | No | `true` (default outside production) generates demo flights on demand for any route/date; set `false` to disable. Fares vary by date, weekend and seasonal demand (New Year, Christmas, summer, Eid, Lunar New Year, Thanksgiving, Diwali, Golden Week) |
| `REQUIRE_EMAIL_VERIFICATION` | No | `true` blocks login until email is verified |
| `PORT` | No | Default 3001 |
| `CORS_ORIGIN` | No | Allowed browser origin(s), comma-separated; default `http://localhost:3000` |

### Frontend (`frontend/.env.local`)

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Yes | Backend API base, e.g. `http://localhost:3001/api` |
| `NEXT_PUBLIC_STRIPE_PK` | No | Stripe publishable key for the checkout form |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

`.env` and `.env.local` are git-ignored. Never commit credentials.

---

## 7. Authentication and Swagger

1. Call `POST /api/auth/login`.
2. The server sets HTTP-only cookies `access_token` (30 min) and `refresh_token` (7 days).
3. In development the response also returns `accessToken`; paste it into **Authorize** in Swagger.
4. Protected endpoints accept either the cookie or `Authorization: Bearer <token>`.
5. Roles: `user`, `airline_moderator`, `hotel_moderator`, `admin`.

The frontend keeps the session through the same HTTP-only cookies, so no token
is stored in browser storage.

---

## 8. API coverage

| Area | Requirement IDs | Highlights |
| --- | --- | --- |
| Authentication & accounts | ACC-01..19 | register, login, refresh, logout, profile, password, admin reset |
| Administration | ACC-13..17, GEN-07, GEN-09..10 | moderators, suspension, provider activation, bookings, reports, audit |
| Airlines & flights | FLT-01..17, FLT-29 | profiles, cabins, policies, one-way/round-trip search, manifests |
| Flight bookings | FLT-19..28 | holds, expiry, passengers, e-ticket, cancel, seat, flight change |
| Hotels & rooms | HTL-01..15, HTL-22 | rooms, availability, blocks, policies, search, reservations |
| Hotel bookings & reviews | HTL-16..26 | reservations, overlap prevention, reviews, moderator replies |
| Payments & refunds | PAY-01..03 | Stripe intents, webhook, retry, policy acceptance, refund status |
| Itineraries & budgeting | ITN-01..28 | days, activities, images, budgets, FX conversion, clone, PDF |
| Blog & community | BLG-01..13 | posts, tags, authors, comments, likes, itinerary linking |
| Supporting services | GEN-07..10 | uploads, notifications, audit logs, reporting |

---

## 9. Frontend map

| Area | Routes |
| --- | --- |
| Public discovery | `/`, `/explore`, `/flights`, `/flights/[id]`, `/hotels`, `/hotels/[id]`, `/blog`, `/blog/[id]`, `/itineraries/public` |
| Accounts | `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/profile`, `/profile/password` |
| Bookings | `/flights/[id]/book`, `/bookings`, `/bookings/flights`, `/bookings/flights/[id]`, `/bookings/hotels`, `/payment/[type]/[id]`, `/payments/[id]`, `/refunds/[id]` |
| Itineraries | `/itineraries`, `/itineraries/new`, `/itineraries/[id]`, `/itineraries/[id]/edit` |
| Community | `/blog/new`, `/blog/my`, `/blog/[id]/edit`, `/blog/author/[id]`, `/favourites`, `/notifications` |
| Moderation | `/moderator/airline`, `/moderator/hotel` |
| Administration | `/admin`, `/admin/accounts`, `/admin/analytics`, `/admin/audit-logs`, `/admin/bookings`, `/admin/moderators`, `/admin/providers`, `/admin/reports` |

The UI follows one design system: `rounded-2xl border border-slate-200 bg-white p-6 shadow-sm`,
`blue-600` accents and the shared `animate-fade-in` transition.

---

## 10. Bonus features (section 12)

| Bonus | Where |
| --- | --- |
| Email verification + password recovery | `backend/src/auth/`, `backend/src/mail/` |
| Email outbox notifications | `backend/src/mail/`, `backend/src/admin/mail` |
| Flight changes + seat selection | `backend/src/flight-bookings/`, `frontend/src/components/SeatMap.tsx` |
| Hotel moderator review replies | `backend/src/reviews/` |
| Bookings attached to itineraries | `backend/src/itineraries/` |
| Itinerary PDF export | `backend/src/itineraries/` |
| Itineraries attached to blog posts | `backend/src/posts/` |
| Admin analytics + favourites | `backend/src/admin/`, `backend/src/favourites/` |

Bonus features are additive and do not replace mandatory functionality.

---

## 11. Reference data

The airport seed file in `backend/seed-data/airports.csv` includes IANA time
zones and is loaded at backend startup, and `backend/seed-data/currencies.csv`
supplies the supported currencies. All eight airports in the supplied reference
sheet are present in the 16-record airport seed. Country and city lists are
derived from those airports. See
[`docs/REQUIREMENTS_AUDIT.md`](docs/REQUIREMENTS_AUDIT.md).

---

## 12. Testing and verification

### Backend

```bash
cd backend

npm run build                    # compile
npm run lint                     # static analysis
npm test                         # unit tests (415 at the latest local run)
npm run test:e2e                 # end-to-end tests (208 at the last audit)
```

Verified locally on 2026-12-09:

- Build: passing
- Unit tests: **415/415** across 17 suites
- E2E tests: **208/208** across 4 suites
- Frontend lint and production build: passing
- Backend lint exits successfully, with existing warnings (see the command output)

Payment endpoints return `503` when Stripe is not configured; this is expected in
local development. The e2e suites disable the email-verification gate
(`backend/test/setup-e2e.ts`) so registration and login work without a mailbox.

**Submission checks remain:** the shared Atlas, Stripe test-mode/webhook, and
FX provider configuration have not been verified here, and interactive
scenarios still need a browser walkthrough. See
[`docs/REQUIREMENTS_AUDIT.md`](docs/REQUIREMENTS_AUDIT.md) and
[`docs/SUBMISSION_READINESS.md`](docs/SUBMISSION_READINESS.md).
Do not treat the project as submission-ready until the official files are
obtained, integrated, and verified.

### Frontend

```bash
cd frontend

npm run lint                     # ESLint, 0 errors / 0 warnings
npm run build                    # production build
```

---

## 13. Security and data integrity

- HTTP-only cookie sessions; no tokens in browser storage
- Role and ownership guards on every protected route
- bcrypt password hashing and failed-login lockout
- Conditional atomic updates prevent seat/room overbooking
- Expiring booking holds release inventory
- Server-side DTO validation with `class-validator`
- Uniform error response shape via `ApiExceptionFilter`
- Raw card data is never stored

---

## 14. AI usage

AI tools were used transparently for design, debugging and documentation. Every
material prompt is recorded in [`AI_PROMPTS.txt`](AI_PROMPTS.txt) with the
contributor, tool, requirement ID and how the output was used. No credentials or
personal data were shared with AI tools.

---

## 15. Troubleshooting

| Problem | Fix |
| --- | --- |
| Airports/countries empty | Start from `backend/` so seed data loads |
| Frontend cannot reach the API | Set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` and restart |
| 401 on protected calls | Log in again; access cookie expires after 30 minutes |
| Payment endpoints return 503 | Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` |
| Mongo transaction error | Use Atlas/replica set, or rely on `runAtomic()` standalone fallback |
| Swagger says route missing | Confirm server started under `/api` prefix |

---

## 16. Status

| Item | Status |
| --- | --- |
| NestJS backend | Complete |
| MongoDB schemas | Complete |
| REST API + Swagger | Available; criteria review and known gaps in `docs/REQUIREMENTS_AUDIT.md` |
| Auth, roles, admin | Complete |
| Flights, hotels, bookings | Complete |
| Payments/refunds | Implemented (Stripe optional at runtime) |
| Itineraries, blog, moderation | Complete |
| Bonus features | Complete |
| Backend tests | 623 passing (415 unit + 208 e2e; verified 2026-12-09) |
| Next.js frontend | Complete |
| Frontend build | Passing (0 lint errors, 0 warnings) |
| Requirements criteria | 104-row sheet reviewed; see `docs/REQUIREMENTS_AUDIT.md` for gaps and limits |
