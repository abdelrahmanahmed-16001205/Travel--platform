# Submission Readiness

**Audit date:** 2026-12-11
**Branch/revision:** `develop` / local, uncommitted evaluation-readiness changes
**Requirements source:** the 104-row Google Sheets export at
[`requirements/project-requirements-user-stories.csv`](requirements/project-requirements-user-stories.csv).

## Current verdict

The website and backend build locally; the backend unit/e2e suites pass. The
evaluation seed was loaded into the configured Atlas database, and representative
API/browser flows were checked. This is not a claim that all 104 workbook rows
have been independently accepted. Real Stripe processing and the full manual
acceptance checklist remain unverified.

## Fixes applied in this pass

| Criterion | Fix |
|---|---|
| GEN-12 | Added `backend/seed-data/currencies.csv`, loaded at startup and persisted to the `referencevalues` collection; `/api/reference-data/currencies` now returns the supported currency list. Airports, cities and countries continue to seed from the airport dataset. |
| ITN-18 | Exchange rates are now cached in the `fxratecaches` MongoDB collection with a 24-hour refresh window, using the stored snapshot when the provider is unavailable, in addition to the in-process cache. |
| ACC-06 | Added `lastActivityAt` tracking on authenticated requests; refresh is rejected after 30 minutes without activity and the refresh token is revoked, so a new login is required. |
| GEN-05 | Hotel and flight result lists now request 10 rows per page to match the page-size rule. |
| FLT-23 | Added a downloadable PDF e-ticket endpoint and a download button on the flight-booking detail page. |

## Verification run after the fixes

- Backend build: passed.
- Backend unit tests: **420 passed** (17 suites); e2e tests: **208 passed** (4 suites). Coverage includes varying weekday flight counts/times, holiday pricing, per-country route exclusions, and the required empty route.
- Backend e2e tests: **208 passed** (4 suites).
- Frontend production build: passed; public blog post, author, and itinerary routes prerendered using SSG.
- Atlas smoke checks: login, CAI→LXR seeded flight, on-demand CAI→DXB, LHR→JFK, and CDG→IST, expected-empty CAI→FRA route, Cairo hotel search, Luxor blog results, public itineraries, airport/city reference data all returned expected responses.
- Browser checks: public post/comments/author, author page, public itinerary, round-trip flight results and EGP pricing rendered. Demo flight and hotel payment confirmation worked with `DEMO_PAYMENTS=true`; flight ticket PDF returned `application/pdf` and `%PDF-`.
- Cross-backend GridFS sharing and atomic seat double-booking protection were verified earlier in this work.

## Remaining verification

1. **Four-device check:** connect all four laptops to the same Atlas database,
   use separate accounts, and verify writes and GridFS uploads from another
   laptop. The current Atlas connection was smoke-tested from this machine.
2. **Stripe:** run a test-mode PaymentIntent, webhook confirmation, failed and
   retried payment, and a refund with real test credentials. Outside production
   a demo path is active when Stripe is unconfigured.
3. **FX provider:** confirm FXRatesAPI responds from the evaluation network (the
   app falls back to the stored snapshot if it does not).
4. **Scenario walkthrough:** the 104 workbook criteria have not all been
   independently executed. Continue against the source CSV and
   `docs/REQUIREMENTS_AUDIT.md`, including mobile/tablet layouts and
   destructive-action/empty-state/validation behavior.
