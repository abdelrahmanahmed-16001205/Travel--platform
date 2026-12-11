# Evaluation Runbook: Shared Data, Seeding, and Multi-Laptop Sync

This runbook covers the evaluation requirement:

> Seed the database with the specified data before attending the evaluation.
> If 4 laptops are working at the same time, updates must sync with the other 3
> (a blog post or anything else).

## 1. How syncing works

The app has no client-side source of truth. Every list, post, booking, review and
profile is read from and written to the backend API, which stores everything in
MongoDB. The browser holds only the session cookie. Therefore any two clients that
talk to the **same backend + same database** see the same data; a new blog post,
hotel, booking or profile change made on one laptop is visible on the others after
the page is loaded or refreshed.

The only thing that can break syncing is giving clients different databases or
different backends. That is controlled entirely by `MONGODB_URI` and
`NEXT_PUBLIC_API_URL`.

## 2. Four-laptop topology (evaluation configuration)

Each laptop runs its own frontend and backend, and **all four backends connect
to the same MongoDB Atlas database**. This avoids LAN-IP/CORS/cookie problems:
each browser uses `localhost` for its own stack. Uploads are stored in MongoDB
GridFS, so an image uploaded through any backend is available through the other
backends as well.

Each laptop signs in with its own account, so activity is attributed correctly.
Reading the blog is public; liking, commenting, publishing, and booking require
a signed-in user. Changes are stored in one database and appear on the other
laptops when their page loads or is refreshed (there is no live push).

1. Allow the four evaluation networks in Atlas. `0.0.0.0/0` can be used only
   for the evaluation window if their changing public IPs cannot be allowlisted.
2. Create `backend/.env` on each laptop using `backend/.env.example`. Set the
   **same** `MONGODB_URI`, `JWT_SECRET`, and `JWT_REFRESH_SECRET` on all four.
3. Set each `frontend/.env.local` to
   `NEXT_PUBLIC_API_URL=http://localhost:3001/api`, then build the frontend
   after setting that variable.
4. Start the backend and frontend on every laptop, then open
   `http://localhost:3000` on that laptop. Use one distinct account per laptop;
   a single account has one refresh-token session.

`CORS_ORIGIN=*` is configured for the evaluation setup. Keep the backend
development-only cookie settings consistent; do not set `NODE_ENV=production`
unless the secure-cookie and HTTPS deployment has been tested.

Do not use `scripts/setup-host.ps1` for this chosen topology: it configures a
single LAN host and conflicts with each laptop using its own localhost stack.

For flight availability, `DEMO_AUTO_FLIGHTS=network` enables multiple daily
on-demand departures among all 15 airport countries. Per-route counts vary by
weekday from one to four (the weekly pattern includes both one- and two-flight
days), and departure hours shift by route/date. Each origin country has two
intentionally excluded destination countries, so the network is broad but not
complete. Fares vary by date and
apply seasonal and regional holiday multipliers, including Egyptian national,
Coptic, Ramadan, and Eid periods.
`DEMO_EMPTY_ROUTE=CAI-FRA@2026-12-20` preserves the required empty-route check.
Use `DEMO_AUTO_FLIGHTS=false` if only the fixed seed flights should be available.

## 3. Seeding

### Automatic seeds (run on every backend boot, idempotent)

| Data | Source | Behaviour |
| --- | --- | --- |
| Airports, currencies | `backend/seed-data/airports.csv`, `currencies.csv` | Upserted by code at startup |
| Signature hotels | `backend/src/hotels/hotels/hotel-seed.service.ts` | Missing hotels inserted, photos backfilled |
| Default airlines | `backend/src/flights/flight-schedule.service.ts` | Inserted once if absent |
| Initial admin | `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` in `backend/.env` | Created or realigned on boot |

Because they are upserts, starting the backend several times (or on several
laptops at once) does not duplicate rows.

### Evaluation seed (Seed List)

The evaluation seed is `backend/scripts/seed-evaluation.mjs`. It inserts the
required demonstration records and can preserve them on subsequent runs.
After dependencies are installed and the backend `.env` points to the target
database:

```powershell
cd backend
npm run seed:evaluation -- --date 2026-12-15
```

The destructive reset/reseed option clears the evaluation collections first.
Use it only when intentionally rebuilding the evaluation database:

```powershell
npm run seed:evaluation:reset -- --date 2026-12-15
```

Use one fixed date `D` from the Seed List and keep it the same for the demo.
`--reapply hold|lock|session` reapplies those exceptional states. `--stripe`
requires real Stripe test credentials and is not a substitute for running the
Stripe webhook test. The official airport CSV is retained; required extra
evaluation records (including Luxor/LXR) are documented in the seed script.

### Minimum pre-evaluation data check

1. `GET /api/reference-data/currencies` returns the seeded currency list
2. `GET /api/reference-data/airports` includes the required airport codes
3. Admin login with `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` returns 200
4. `GET /api/hotels/search?limit=5` returns hotels
5. `GET /api/flights/search?...` returns flights (or demo flights are generated)

## 4. Verifying sync on the day

1. Laptop A: log in and publish a blog post (or add a favourite).
2. Laptop B: log in as another user, open `/blog`, refresh.
3. The new post is present. Deleting it on A removes it on B after refresh.

This works because both laptops read from the same API and database.

The full four-session scenario was executed against one backend with separate
cookie jars, 17/17 checks passed: four independent accounts registered and
signed in, laptop 1 published a post, laptop 2 liked it, laptop 3 commented on
it, laptop 4 opened the post and saw the like and the comment, then laptop 1
deleted the post and it disappeared for laptop 4.

## 5. Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `backend/.env` | **Must be the same shared database on every laptop** |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | `backend/.env` | Session signing; keep identical across laptops |
| `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` | `backend/.env` | Admin account seeded on boot |
| `CORS_ORIGIN` | `backend/.env` | Allowed frontend origins; `*` reflects any origin |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | Backend base URL including `/api` |
| `REQUIRE_EMAIL_VERIFICATION` | `backend/.env` | Set `false` if the evaluation has no mailbox access |

## 6. Known limits and verification

- Updates are shared through Atlas and appear after reload/navigation; there is
  no websocket live push.
- GridFS requires MongoDB connectivity and sufficient Atlas storage.
- Real Stripe test-mode payment, webhook, failure/retry, and refund acceptance
  still require Stripe test credentials and an externally reachable webhook
  (for example Stripe CLI forwarding). Without keys, do not claim a real Stripe
  transaction was demonstrated.
- The CSV remains the authoritative acceptance checklist. Automated suite
  results and representative smoke tests are evidence, not proof that every
  one of its 104 user-story rows has been independently accepted.
