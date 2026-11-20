# Backend

NestJS REST API for the Travel Platform. MongoDB via Mongoose, cookie-based JWT auth,
role-based access, Swagger docs and optional Stripe payments.

## Requirements

- Node.js 20.19+ (or 22.12+)
- MongoDB (Atlas or a local instance)
- npm

## Setup

```bash
npm ci
Copy-Item .env.example .env    # macOS/Linux: cp .env.example .env
```

Generate JWT secrets (the two must differ):

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

## Environment

| Variable | Notes |
| --- | --- |
| `MONGODB_URI` | Required. `mongodb://` or `mongodb+srv://` URI. |
| `JWT_SECRET` | Required. At least 32 characters, not a placeholder. |
| `JWT_REFRESH_SECRET` | Required. At least 32 characters, different from `JWT_SECRET`. |
| `NODE_ENV` | `development` by default. `production` enables secure cookies. |
| `REQUIRE_EMAIL_VERIFICATION` | Optional. Set to `true` to block login until the email address is verified. |
| `PORT` | 3001. |
| `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` | Optional. Creates the first admin if none exists. Password: 12+ chars with a letter and a number. |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Optional. Without them, payment endpoints return 503. |
| `FXRATES_API_KEY` | Optional. FXRatesAPI's free `latest`, `currencies` and `convert` endpoints work without it; the key is read only by the backend. |

## Run

```bash
npm run start:dev     # watch mode
npm run build
npm run start:prod    # runs dist/main
```

Start from this `backend/` directory so `seed-data/airports.csv` is found. The API listens
on http://localhost:3001 with every route under `/api`.

## API docs

- Swagger UI: http://localhost:3001/api/docs
- OpenAPI JSON: http://localhost:3001/api/docs-json

Log in with `POST /api/auth/login`. The response sets an HTTP-only `access_token` cookie
that Swagger sends automatically. Access tokens last 30 minutes, refresh tokens 7 days;
`POST /api/auth/refresh` issues new ones.

Outside production the same response also returns `accessToken` and `refreshToken`, so
you can press **Authorize** in Swagger UI and paste the token. Protected endpoints
accept `Authorization: Bearer <token>` or the cookie; production returns cookies only.

The repository root keeps a local, git-ignored `EVALUATION-TEST-GUIDE.md` and
`EVALUATION-TEST-GUIDE.pdf` that walk all 161 operations across 24 phases (14 core, 9
bonus and a final gap-closure phase), with accounts, prepared records, bodies and expected
responses.

## Request lifecycle

```
cookie-parser
    → JwtAuthGuard        (reads the access_token cookie or Bearer token)
    → RolesGuard          (@Roles check)
    → ValidationPipe      (whitelist + transform; DTOs)
    → Controller
    → Service
    → Mongoose / MongoDB
    → ApiExceptionFilter  (uniform error shape)
```

## Modules

| Module | Responsibility |
| --- | --- |
| `auth` | register, login, refresh, logout, profile, password, email verification, recovery |
| `users` | user schema, account state and profile aliases |
| `admin` | account administration, provider activation, analytics, bookings, audit logs, moderation |
| `airlines` | airline records, baggage/cancellation policies and ownership |
| `flights` | schedules, cabins, round-trip search, manifests |
| `flight-bookings` | create, list, detail, e-ticket, holds, passengers, seat selection, flight changes, refund quotes, cancel |
| `hotels` | policies, availability editing, rooms, search, details |
| `hotel-bookings` | list, detail, reservation holds, refund quotes, cancel |
| `reviews` | verified reviews, rating rollups, moderator replies |
| `itineraries` | day plans, activity images, FX budget, hotel/flight suggestions, transport, booking links, PDF export |
| `posts` | discovery filters and tags/authors, community content, likes, comments, linked itineraries |
| `notifications` | in-app events |
| `favourites` | saved flights, hotels and itineraries |
| `mail` | local mail outbox used by verification, recovery and notifications |
| `payments` | Stripe intents, webhook, payment/refund reads and retry |
| `exchange-rates` | live FXRatesAPI rates, currency list and conversion |
| `reference-data` | airports (including `/api/airports` alias), countries, cities, currencies, attractions |
| `uploads` | image validation and storage |
| `common` | guards, decorators, filters, `runAtomic` |

Each feature folder keeps its controller, service and Mongoose schemas side by side.

## Data integrity

- **Atomic inventory.** Seat and room holds are conditional `findOneAndUpdate` writes, so
  concurrent requests can't take the same inventory.
- **Topology-aware transactions.** `runAtomic()` (`src/common/transaction.ts`) uses real
  transactions on Atlas/replica sets and plain sessions on standalone MongoDB.
- **Expiring holds.** Held bookings carry `holdExpiresAt`, so abandoned holds release
  inventory.
- **Rolling ratings.** Review edits and deletions recalculate the hotel's average rating
  and count.
- **Seat maps.** Seats are generated from the booked cabin's capacity, and assignment
  rejects seats already held by another active booking on the same flight.

## Auth and roles

JWTs are stored in HTTP-only cookies (`SameSite=Lax`, `Secure` in production). The
`access_token` lives 30 minutes; `refresh_token` lives 7 days. Protected routes use
`JwtAuthGuard`, which accepts the cookie or a standard `Authorization: Bearer <token>`
header, and `RolesGuard` enforces:

| Role | Can do |
| --- | --- |
| `user` | own bookings, itineraries, posts, reviews, notifications, favourites, profile |
| `airline_moderator` | the airline assigned to the account and its flights |
| `hotel_moderator` | the hotel assigned to the account, its rooms and availability |
| `admin` | accounts, providers, moderation, reports |

## Testing

```bash
npm test -- --runInBand          # unit
npm run test:e2e -- --runInBand  # end-to-end
npm run lint
npm run build
```

The e2e suite starts the Nest app and needs a reachable MongoDB instance.

## Adding a module

1. Create `src/<feature>/` with a schema, DTOs and a service.
2. Add a controller with `@ApiTags` and the guards it needs.
3. Create `<feature>.module.ts` and register the schema with
   `MongooseModule.forFeature([...])`.
4. Add the module to `src/app.module.ts`.
5. Start the API and exercise it in Swagger.

DTOs should use `class-validator` for rules and `@ApiProperty` for examples, so Swagger
shows a usable payload.

## Notes

- The admin bootstrap only creates an account when no administrator exists, and that
  account must change its password on first login.
- Stripe is optional. Without keys, `flight-intent`, `hotel-intent` and `stripe-webhook`
  return **503 "Online payments are not configured"**. Payment status and refund reads are
  separate and still work (or return `404` when no record exists).
- Exchange rates use FXRatesAPI from the backend only. The free endpoints work without
  `FXRATES_API_KEY`; invalid codes return `400` and a transient provider failure uses a
  cached snapshot before returning `503`.
- Public discovery reads (catalogue, published posts/itineraries, airports and exchange
  rates) use an optional JWT guard, so anonymous Swagger calls succeed while signed-in
  calls can still see owner-specific data.
- Uploads: `POST /api/uploads/image`, field `file`, JPG/PNG only, max 5 MB, saved under
  `uploads/`.
- Mail is local: `MailService` stores messages in the `mailmessages` collection instead of
  sending SMTP. Admins can read the outbox from Swagger. Auth responses include a
  `devToken` outside production so verification and reset can be completed locally.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Transaction error | Use Atlas or a replica set, or rely on `runAtomic()`'s standalone fallback. |
| Airports/countries are empty | Start from `backend/` so `seed-data/airports.csv` loads. |
| 401 on protected calls | Log in again; access cookies expire after 30 minutes. |
