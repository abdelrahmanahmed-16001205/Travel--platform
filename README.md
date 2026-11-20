# Travel Platform

Backend-only scaffold for the Software Project I (Winter 2026) Travel Planning and Booking Platform.

## Branches

- `main`: stable milestone/release versions.
- `develop`: integration branch for completed work.

Feature branches are created from `develop` and merged back into `develop` via pull requests. At a milestone, `develop` is merged into `main`.

## Structure

```text
backend/
  src/        feature modules (empty placeholders)
  test/       e2e tests
  seed-data/  reference datasets
  package.json
  tsconfig.json
  nest-cli.json
  .env.example
docs/
  requirements/
  api/
```

Milestone 1 implements the NestJS backend and MongoDB data layer. The frontend will be added in Milestone 2.
