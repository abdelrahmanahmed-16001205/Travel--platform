# Requirements Trace Review

**Source:** `docs/requirements/project-requirements-user-stories.csv`  
**Rows reviewed:** 104 (16 Accounts/Admin, 20 Flights, 20 Hotels,
4 Payments/Policies, 15 Itineraries, 11 Blog, 18 Cross-cutting).

This is an implementation and evidence review, not a claim that 104 independent
acceptance scenarios were executed. Unit and e2e suites pass, but they do not
individually prove every sentence in each criterion.

## Resolved in this pass

| Criterion | Result | Change |
|---|---|---|
| GEN-12 | **Implemented** | Airports seed from `airports.csv` (all 8 codes in the supplied sheet are present); supported currencies seed from the new `currencies.csv` and are persisted to the `referencevalues` collection. Countries/cities remain derived from airport rows. |
| ITN-18 | **Implemented** | Rates are persisted in the `fxratecaches` collection with a 24-hour refresh window; the last stored snapshot is used when the provider is unavailable, and the rate date is returned. |
| ACC-06 | **Implemented** | `lastActivityAt` is recorded on authenticated requests; refresh is rejected and the refresh token revoked after 30 minutes without activity. |
| GEN-05 | **Aligned for public lists** | Hotel and flight results request 10 per page. Admin and selector endpoints still accept larger `limit` values where a picker needs the full list. |
| FLT-23 | **Implemented locally** | Added an authenticated PDF e-ticket download endpoint and a download action on the confirmed booking page. The endpoint returned `application/pdf` with a `%PDF-` signature in a browser-run demo booking. |

## Latest local evidence

- Backend unit tests: **420/420**; e2e tests: **208/208**.
- Backend build and frontend production build passed. Public post, author, and itinerary routes are statically generated from server-fetched public data with revalidation.
- Atlas smoke pass on 2026-12-11 after seeding D=2026-12-15: login returned EGP; CAI→LXR at D+5 returned a flight; the required empty CAI→FRA route returned zero; Cairo hotel search, Luxor-tagged posts, public itineraries, airports, and currencies returned 200.
- On-demand evaluation network smoke pass: every one of 15 country origins had a served route and its two excluded destinations returned zero. Weekly route counts vary by day (Sun–Sat: 2, 4, 1, 3, 2, 4, 3), and departure hours shift by route/date. Holiday fare multipliers cover global, national, and Egyptian holidays.
- Earlier live API smoke run: **74/74** assertions passed, using demo payments.
- Additional scenario run: **22/22** passed, covering idle expiry, self-deactivation, moderator provisioning and first-login password change, hotel room availability and conflicting holds, provider visibility, airline policy/flight creation and cancellation, comment lifecycle, favourites, reports, and uploads.
- Browser checks rendered public post/comments/author, author page, public itinerary, round-trip flight results and EGP prices. A demo flight and hotel payment completed; the flight e-ticket PDF endpoint returned `application/pdf` and `%PDF-`.
- Current Atlas reference endpoints returned 17 airports, 15 currencies, and 17 cities. Dataset counts may grow when supplemental evaluation data is loaded.

The real Stripe test-mode flow remains unverified: Stripe credentials are not
configured in this checkout. The payment confirmation just described used the
explicit local demo-payment mode; it is not evidence of Stripe processing.

## Remaining verification

| Area | Check |
|---|---|
| PAY-01, PAY-03 | Real Stripe test-mode PaymentIntent, webhook confirmation, retry after failure, and refund status. Demo payments are used only outside production when Stripe is unconfigured. |
| ITN-18 | Confirm FXRatesAPI reachability from the evaluation network; fallback is the stored snapshot. |
| ACC-01..19, FLT-*, HTL-*, ITN-*, BLG-*, GEN-01..17 | Run the workbook scenarios in the browser with the evaluation database. Feature areas and broad automated coverage exist; scenario-level acceptance is still the grader's checklist. |
| GEN-14..17 | Manual usability, responsive, and visual-consistency review. |
| Full checklist | Many composite requirements have only representative coverage. In particular, round-trip purchase as one booking, child/infant DOB/fare rules, email delivery, hotel review lifecycle, and all cancellation/refund side effects were not demonstrated end-to-end in the local smoke pass. Do not treat a passing component assertion as a pass for the full row. |

## Reference-data note

The separately supplied airport sheet contains eight airports, all already
present in `backend/seed-data/airports.csv`. The requirements sheet has no
attractions criterion, so attractions data is not required by this sheet.
