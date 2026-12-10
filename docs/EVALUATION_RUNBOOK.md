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

## 2. Choose one topology

### One-command host setup (recommended: Option B)

On the laptop that will host, from the repository root:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\setup-host.ps1
```

The script detects the LAN address, writes `NEXT_PUBLIC_API_URL` into
`frontend/.env.local`, sets `CORS_ORIGIN=*` in `backend/.env`, and adds firewall
rules for TCP 3000/3001 when run as Administrator. Re-run it if the Wi-Fi
address changes. Then start the backend and `npm run dev -- -H 0.0.0.0`.

### Network on the day

All four laptops must reach each other. Two ways, in order of reliability:

1. **The host creates the hotspot** (most reliable). On the host: Settings →
   Network & internet → Mobile hotspot → turn on. The other three laptops join
   that hotspot. The host is then the gateway, usually `192.168.137.1`, so it can
   always be reached. Run `scripts\setup-host.ps1` again after starting the
   hotspot, because the address changed.
2. **Everyone joins the same router/hotspot.** Works when the access point allows
   client-to-client traffic. Many phone hotspots and guest Wi-Fi networks enable
   client isolation, which silently blocks laptop-to-laptop access; if the other
   three cannot open the URL, switch to way 1.

`NEXT_PUBLIC_API_URL` is read when the frontend starts, so run
`setup-host.ps1` before `npm run dev`, and restart the frontend whenever the
host's address changes.

Each laptop signs in with its own account, so activity is attributed correctly.
Reading the blog is public; liking, commenting, publishing, and booking require
a signed-in user. Changes are stored in one database and appear on the other
laptops when their page loads or is refreshed (there is no live push).

### Option A — Each laptop runs the full stack, all share one Atlas database

1. Create one MongoDB Atlas cluster and one database user. Whitelist all four
   laptops (or use `0.0.0.0/0` for the evaluation window only).
2. Put the same `MONGODB_URI` in `backend/.env` on all four laptops.
3. Keep the default local URLs:
   - `backend/.env`: `PORT=3001`, `CORS_ORIGIN=http://localhost:3000`
   - `frontend/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:3001/api`
4. On each laptop run `npm run start:dev` in `backend` and `npm run dev` in
   `frontend`, then open `http://localhost:3000`.

`localhost:3000` and `localhost:3001` are the same site to the browser (ports are
ignored for cookies), so login cookies work without extra configuration. All four
backends write to the same Atlas database, so data syncs.

### Option B — One host serves the app, the other laptops use a browser

1. On the host laptop set `MONGODB_URI` to the shared Atlas database (or keep a
   local MongoDB, since there is only one backend). Run
   `scripts\setup-host.ps1` so the frontend points at this machine's LAN address.
2. Start the backend normally. Node listens on all interfaces.
3. Start the frontend bound to the LAN:
   `npm run dev -- -H 0.0.0.0`
4. Allow inbound TCP 3000 (and 3001 if the frontend calls the backend directly)
   through Windows Firewall on the host.
5. On the other three laptops open `http://<host-ip>:3000`.

If the browser on another laptop calls the backend directly, add that laptop's
frontend origin to `CORS_ORIGIN` in `backend/.env`
(`CORS_ORIGIN=http://192.168.1.10:3000,http://192.168.1.11:3000,...`), or set
`CORS_ORIGIN=*` to let the backend reflect any origin during the evaluation.

Both options satisfy the requirement; Option B needs no per-laptop setup.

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

### Supplied evaluation data

When the dataset is shared, place it under `backend/seed-data/` and import it
before the evaluation:

```powershell
# JSON array or JSON Lines exported per collection
mongoimport --uri "$env:MONGODB_URI" --collection posts --file seed-data/posts.json --jsonArray
```

Rules that keep the API happy:

- Keep `_id` values as valid ObjectIds or omit them so MongoDB generates them.
- Reference users by real `_id` values from the `users` collection.
- Use ISO 3166-1 alpha-2 country codes (`EG`, `AE`) and the seeded `cityId`
  values (`cairo`, `dubai`) for itineraries, flights and hotels.
- For accounts, create them through the API or set a bcrypt hash; do not insert
  plain-text passwords.
- After importing, start the backend once so the automatic seeds run, then open
  `GET /api/reference-data/airports` and confirm the expected rows.

### Minimum pre-evaluation data check

1. `GET /api/reference-data/currencies` → 13 currencies
2. `GET /api/reference-data/airports` → 16 airports, including CAI, DXB, LHR,
   JFK, CDG, FRA, IST, SIN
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

## 6. Known limits

- Updates appear after a page load/refresh or navigation; there is no websocket
  push. If the evaluators expect changes to appear without any interaction, a
  polling or realtime layer has to be added.
- Uploaded files live on the laptop that runs the backend (`backend/uploads`).
  With Option A each laptop has its own uploads folder, so an image uploaded on
  one laptop is not visible on the others even though the post row is shared. Use
  Option B for a single uploads folder, or move uploads to shared object storage.
