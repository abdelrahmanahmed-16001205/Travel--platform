# Travel Planning and Booking Platform

**Software Project I - Winter 2026 - Milestone 2 backend service**

The backend service for the full-stack travel platform. It provides the NestJS REST API and MongoDB data layer used by the Next.js frontend in `../frontend`.

![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)
![Swagger](https://img.shields.io/badge/OpenAPI-Swagger-85EA2D?logo=swagger&logoColor=black)
![Status](https://img.shields.io/badge/Milestone%202-Integration-success)

---

## 1. Backend scope

This package provides:

- MongoDB schemas and relationships for all domain entities
- Feature-based NestJS modules, controllers, services and DTOs
- Authentication, authorization, ownership checks and role-based access control
- Full REST API documented in Swagger UI
- Booking, inventory, payment, refund, itinerary, budgeting, blog and moderation logic
- Server-side validation, consistent error responses, filtering, sorting and pagination
- In-app notifications and administrative audit logging
- All optional section-12 bonus features

The integrated Next.js frontend is in `../frontend`; see the root README for the
full-stack setup and project status.

---

## 2. Architecture

The project follows **Model-View-Controller (MVC)**:

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Model | MongoDB Atlas + Mongoose | Schemas, relationships, persistence, atomic updates |
| Controller | NestJS | HTTP routing, DTO validation, guards, REST responses |
| View | Next.js (Milestone 2) | Public pages, booking flows, dashboards |

Backend modules:

```text
auth, users, admin, airlines, flights, flight-bookings,
hotels, hotel-bookings, reviews, payments, bookings,
itineraries, posts, notifications, reports, favourites,
exchange-rates, uploads, mail, reference-data, common, config
```

Cross-cutting infrastructure lives in `src/common`: JWT/guards, role decorators, current-user decorator, uniform exception filter, and `runAtomic()` for topology-aware transactions.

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

---

## 6. Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB Atlas or local connection string |
| `JWT_SECRET` | Yes | 32+ random characters |
| `JWT_REFRESH_SECRET` | Yes | 32+ random characters, different from `JWT_SECRET` |
| `NODE_ENV` | No | `development` by default; `production` enables secure cookies |
| `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` | No | Seeds the first admin if none exists |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | No | Stripe test mode; without them payment endpoints return 503 |
| `FXRATES_API_KEY` | No | Free FXRatesAPI endpoints work without it; read only by backend |
| `REQUIRE_EMAIL_VERIFICATION` | No | `true` blocks login until email is verified |
| `PORT` | No | Default 3001 |

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

`.env` is git-ignored. Never commit credentials.

---

## 7. Authentication and Swagger

1. Call `POST /api/auth/login`.
2. The server sets HTTP-only cookies `access_token` (30 min) and `refresh_token` (7 days).
3. In development the response also returns `accessToken`; paste it into **Authorize** in Swagger.
4. Protected endpoints accept either the cookie or `Authorization: Bearer <token>`.
5. Roles: `user`, `airline_moderator`, `hotel_moderator`, `admin`.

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
| Payments & refunds | PAY-01..03, PAY-02 | Stripe intents, webhook, retry, policy acceptance, refund status |
| Itineraries & budgeting | ITN-01..28 | days, activities, images, budgets, FX conversion, clone, PDF |
| Blog & community | BLG-01..13 | posts, tags, authors, comments, likes, itinerary linking |
| Supporting services | GEN-07..10 | uploads, notifications, audit logs, reporting |

---

## 9. Bonus features (section 12)

| Bonus | Where |
| --- | --- |
| Email verification + password recovery | `auth/`, `mail/` |
| Email outbox notifications | `mail/`, `admin/mail` |
| Flight changes + seat selection | `flight-bookings/` |
| Hotel moderator review replies | `reviews/` |
| Bookings attached to itineraries | `itineraries/` |
| Itinerary PDF export | `itineraries/` |
| Itineraries attached to blog posts | `posts/` |
| Admin analytics + favourites | `admin/`, `favourites/` |

Bonus features are additive and do not replace mandatory functionality.

---

## 10. Reference data

The backend loads airport records, including IANA time zones, from
`seed-data/airports.csv` and supported currencies from
`seed-data/currencies.csv` at startup. All eight airport codes in the supplied
reference sheet are in this 16-record airport seed. Country and city lists are
derived from airport rows. See the root
[`docs/REQUIREMENTS_AUDIT.md`](../docs/REQUIREMENTS_AUDIT.md).

---

## 11. Testing and verification

```bash
cd backend

npm run build                    # compile
npm run lint                     # static analysis
npm test                         # unit tests
npm run test:e2e                 # end-to-end tests
```

Current results:

- Build: passing (verified 2026-12-09)
- Unit tests: **415/415** across 17 suites
- E2E tests: **208/208** across 4 suites
- Lint: exits successfully, with existing warnings

Use the team's actual evaluation configuration for final verification. The
shared Atlas, Stripe test-mode/webhook, and FX provider have not been validated
here; see the root requirements audit for known verification limits.

Payment endpoints return `503` when Stripe is not configured; this is expected in local development.

---

## 12. Security and data integrity

- HTTP-only cookie sessions; no tokens in browser storage
- Role and ownership guards on every protected route
- bcrypt password hashing and failed-login lockout
- Conditional atomic updates prevent seat/room overbooking
- Expiring booking holds release inventory
- Server-side DTO validation with `class-validator`
- Uniform error response shape via `ApiExceptionFilter`
- Raw card data is never stored

---

## 13. AI usage

AI tools were used transparently for design, debugging and documentation. Every material prompt is recorded in [`AI_PROMPTS.txt`](AI_PROMPTS.txt) with the contributor, tool, requirement ID and how the output was used. No credentials or personal data were shared with AI tools.

---

## 14. Troubleshooting

| Problem | Fix |
| --- | --- |
| Airport seed data missing | Start from `backend/` so `seed-data/airports.csv` loads |
| 401 on protected calls | Log in again; access cookie expires after 30 minutes |
| Payment endpoints return 503 | Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` |
| Mongo transaction error | Use Atlas/replica set, or rely on `runAtomic()` standalone fallback |
| Swagger says route missing | Confirm server started under `/api` prefix |

---

## 15. Status

| Milestone 2 backend item | Status |
| --- | --- |
| NestJS backend | Complete |
| MongoDB schemas | Complete |
| REST API + Swagger | Available; criteria review and known gaps in root `docs/REQUIREMENTS_AUDIT.md` |
| Auth, roles, admin | Complete |
| Flights, hotels, bookings | Complete |
| Payments/refunds | Implemented (Stripe optional at runtime) |
| Itineraries, blog, moderation | Complete |
| Bonus features | Complete |
| Tests | 623 passing (415 unit + 208 e2e; verified 2026-12-09) |
| Frontend | Integrated in `../frontend` for Milestone 2 |
