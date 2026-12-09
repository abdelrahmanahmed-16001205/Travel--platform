# Submission Readiness

**Audit date:** 2026-12-09  
**Branch/revision:** `develop` / `6915020` plus local verification fixes
**Requirements source:** the 104-row Google Sheets export at
[`requirements/project-requirements-user-stories.csv`](requirements/project-requirements-user-stories.csv).

## Current verdict

The website builds and the automated suites pass. The e-ticket PDF gap found
during this audit is fixed locally. Representative scenarios pass, but the 104
workbook rows have not all been independently verified; remaining items include
external integrations and full scenario/UI acceptance.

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
- Backend unit tests: **415 passed** (17 suites).
- Backend e2e tests: **208 passed** (4 suites).
- Frontend lint: passed.
- Frontend production build: passed.
- Backend lint: exits successfully with existing warnings.
- Live API smoke pass: **74/74 assertions passed** across representative account, flight, hotel, itinerary, blog, reference-data and admin flows.
- Additional live scenarios: **22/22 passed** covering idle timeout, self-deactivation, moderator provisioning, room/flight management, availability conflicts, comments, reports, favourites and uploads.
- Browser check: completed a demo flight booking; the authenticated ticket page displayed the new PDF download action and returned a valid `%PDF-` file. A guest opening `/bookings/flights` was redirected to `/login`.

## Remaining verification

1. **Submission environment:** confirm the shared MongoDB Atlas URI and
   production-like `NODE_ENV`/cookie settings used for evaluation.
2. **Stripe:** run a test-mode PaymentIntent, webhook confirmation, failed and
   retried payment, and a refund with real test credentials. Outside production
   a demo path is active when Stripe is unconfigured.
3. **FX provider:** confirm FXRatesAPI responds from the evaluation network (the
   app falls back to the stored snapshot if it does not).
4. **Scenario walkthrough:** the 104 workbook criteria have not all been
   independently executed. Continue against the source CSV and
   `docs/REQUIREMENTS_AUDIT.md`, including mobile/tablet layouts and
   destructive-action/empty-state/validation behavior.
