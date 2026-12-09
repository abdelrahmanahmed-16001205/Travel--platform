# Submission Readiness

**Audit date:** 2026-12-09  
**Branch/revision:** `develop` / `5d1a1f8` plus local audit and fix changes  
**Requirements source:** the 104-row Google Sheets export at
[`requirements/project-requirements-user-stories.csv`](requirements/project-requirements-user-stories.csv).

## Current verdict

The website builds, the automated suites pass, and the criteria gaps recorded in
the first audit have been addressed in code. The remaining open items are
configuration and scenario verification in the real submission environment,
not known missing features.

## Fixes applied in this pass

| Criterion | Fix |
|---|---|
| GEN-12 | Added `backend/seed-data/currencies.csv`, loaded at startup and persisted to the `referencevalues` collection; `/api/reference-data/currencies` now returns the supported currency list. Airports, cities and countries continue to seed from the airport dataset. |
| ITN-18 | Exchange rates are now cached in the `fxratecaches` MongoDB collection with a 24-hour refresh window, using the stored snapshot when the provider is unavailable, in addition to the in-process cache. |
| ACC-06 | Added `lastActivityAt` tracking on authenticated requests; refresh is rejected after 30 minutes without activity and the refresh token is revoked, so a new login is required. |
| GEN-05 | Hotel and flight result lists now request 10 rows per page to match the page-size rule. |

## Verification run after the fixes

- Backend build: passed.
- Backend unit tests: **413 passed** (16 suites).
- Backend e2e tests: **208 passed** (4 suites).
- Frontend lint: passed.
- Frontend production build: passed.
- Backend lint: exits successfully with existing warnings.

## Remaining verification (not code gaps)

1. **Submission environment:** confirm the shared MongoDB Atlas URI and
   production-like `NODE_ENV`/cookie settings used for evaluation.
2. **Stripe:** run a test-mode PaymentIntent, webhook confirmation, failed and
   retried payment, and a refund with real test credentials. Outside production
   a demo path is active when Stripe is unconfigured.
3. **FX provider:** confirm FXRatesAPI responds from the evaluation network (the
   app falls back to the stored snapshot if it does not).
4. **Scenario walkthrough:** exercise the workbook scenarios in a browser,
   including mobile/tablet layouts and the destructive-action/empty-state/
   validation messages.
