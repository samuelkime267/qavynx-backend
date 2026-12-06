# Qavynx API

The backend for Qavynx, a personal-finance app: transactions, a derived balance, analytics, monthly budgets, and savings goals.

It is a **modular monolith** built with Express 5 and MongoDB. Every response uses one envelope, every request is validated with Zod, and balance-changing writes run in a Mongo session so the ledger and the cached balance stay consistent.

## Stack

- Node.js + Express 5
- TypeScript (strict, CommonJS)
- MongoDB / Mongoose 9
- Zod 4
- JWT access tokens + HttpOnly refresh cookie
- Passport (Google OAuth 2.0)
- Helmet, `express-rate-limit`, 100 kB body limits
- Nodemailer, bcrypt

## Requirements

- Node.js 20 LTS or newer
- A MongoDB deployment that supports multi-document transactions (Atlas, or a local replica set). A standalone `mongod` will fail balance-changing writes.
- SMTP credentials for verification/reset email (optional for local API work)
- Google OAuth credentials (optional; only needed for the Google login flow)

## Quick start

```bash
cd backend
npm install
# create .env using the variables below
npm run dev
```

The API starts on `http://localhost:2607` by default. All routes are under `/api/v1`.

On startup the app connects to MongoDB and seeds the default categories if none exist. Seeding is idempotent, so restarts do not duplicate them.

## Environment

Create `backend/.env`. It is gitignored — never commit it.

| Variable                 | Required         | Purpose                                                                               |
| ------------------------ | ---------------- | ------------------------------------------------------------------------------------- |
| `PORT`                   | No               | HTTP port. Defaults to `2607`.                                                        |
| `NODE_ENV`               | No               | `development` or `production`. Production enables `Secure` / `SameSite=None` cookies. |
| `MONGO_URL`              | Yes              | MongoDB connection string. Must support transactions.                                 |
| `JWT_SECRET`             | Yes              | Signs access and refresh tokens.                                                      |
| `JWT_ACCESS_EXPIRES_IN`  | No               | Access-token lifetime. Defaults to `5m`.                                              |
| `JWT_REFRESH_EXPIRES_IN` | No               | Refresh-token lifetime. Defaults to `30d`.                                            |
| `GOOGLE_CLIENT_ID`       | For Google login | OAuth client id.                                                                      |
| `GOOGLE_CLIENT_SECRET`   | For Google login | OAuth client secret.                                                                  |
| `SMTP_HOST`              | For email        | SMTP server host.                                                                     |
| `SMTP_PORT`              | For email        | SMTP port.                                                                            |
| `SMTP_USER`              | For email        | SMTP username.                                                                        |
| `SMTP_PASS`              | For email        | SMTP password.                                                                        |
| `FRONTEND_URL`           | Yes              | CORS allowlist and the base URL used in password-reset links.                         |
| `BASE_URL`               | For Google login | Public backend URL used to build the OAuth callback.                                  |
| `HASH_SECRET`            | Yes              | HMAC key for OTPs and password-reset tokens at rest.                                  |

The defaults in `src/config/env.ts` are for local development. Provide real secrets in production.

## Scripts

| Command                   | What it does                                                        |
| ------------------------- | ------------------------------------------------------------------- |
| `npm run dev`             | `ts-node-dev` with `@/` path mapping and restart on change.         |
| `npm run build`           | `tsc && tsc-alias` — emits `dist/` and rewrites the `@/` alias.     |
| `npm start`               | Runs the compiled server from `dist/server.js`.                     |
| `npm test`                | Vitest: unit + integration suites.                                  |
| `npm run typecheck`       | Typecheck `src/` without emitting.                                  |
| `npm run typecheck:test`  | Typecheck `src/` and `tests/` (includes the test config).           |
| `npm run migrate:category`| One-off category migration in `src/scripts/migrations/`.            |
| `npm run migrate:money`   | Manual major→minor money migration (see below).                     |

Use `npm run build`, not bare `tsc`: without `tsc-alias`, the `@/` alias is left in the emitted JavaScript and `npm start` fails.

## API conventions

Base path: `/api/v1`.

Every success:

```json
{
  "success": true,
  "message": "Transactions retrieved successfully",
  "data": {}
}
```

A validation error (the envelope also carries `errors` when field-level detail exists):

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "amount", "message": "Amount is required" }]
}
```

`data` is omitted when there is nothing to return (logout, email verification). Zod failures return `422`; cast errors become `404`; duplicate keys return `400`; Mongoose validation returns `422`; unknown failures return `500` without internals.

Authentication:

- Access token: `Authorization: Bearer <token>`.
- Refresh token: `refreshToken` cookie, `HttpOnly`, scoped to `/api/v1/auth`, 30 days. It is never returned in JSON.
- The client refreshes an expired access token with `POST /auth/refresh-token`. Each refresh rotates the cookie and revokes the previous token.
- Tokens carry a `type` claim, so a refresh token cannot be used as an access token.
- `POST /auth/demo` starts a shared demo session without exposing credentials.

Listing endpoints accept `page` (default `1`) and `count` (default `20`, max `100`). `GET /transaction` returns `transactions` plus a `pagination` object (`currentPage`, `prevPage`, `nextPage`, `maxPage`, `count`, `totalItems`).

## Modules

| Module      | Base path      | Endpoints | Highlights                                                                         |
| ----------- | -------------- | --------- | ---------------------------------------------------------------------------------- |
| Auth        | `/auth`        | 11        | Register, login, demo, logout, refresh, Google OAuth, email verification, reset    |
| User        | `/user`        | 2         | Current profile, current balance                                                   |
| Category    | `/category`    | 6         | List by type, CRUD, seed defaults                                                  |
| Transaction | `/transaction` | 8         | CRUD, filters + pagination, totals, cashflow, analytics                            |
| Budget      | `/budget`      | 6         | Monthly CRUD, suggestions from history, move money                                 |
| Goal        | `/goal`        | 5         | CRUD, contributions, derived progress                                              |

Selected routes:

```text
POST   /auth/register
POST   /auth/login
POST   /auth/demo
POST   /auth/refresh-token
GET    /user/me
GET    /user/balance
GET    /transaction?page=1&count=20&type=Expense&search=food
POST   /transaction
GET    /transaction/analytics?duration=month
GET    /budget?year=2026&month=2
POST   /budget/:id/move
POST   /goal/:id/contribute
```

## Data behaviour worth knowing

- **Money is stored in integer minor units** (kobo/cents). API payloads stay in major units (`12.34`), so clients never deal with scaled integers. Mongoose getters/setters convert at the model boundary.
- **Balance is a materialised view of the ledger.** Create, update, and delete adjust `user.balance` and the transaction in one Mongo session. Goal contributions use a conditional debit inside `session.withTransaction`, so racing contributions cannot overdraw and transient write conflicts retry.
- **Category data is snapshotted into transactions.** Renaming or deleting a category does not rewrite financial history.
- **Budget `spent` is never stored.** It is aggregated from transactions on every read, so edits and deletes cannot leave a stale number.
- **Goal contributions are expenses.** A contribution debits the balance and creates an `Expense` in the `savings` category with `goalId`, so it appears in the ledger and analytics.
- **One budget per month.** A unique `{ user, periodStart }` index enforces it.
- **Search is escaped** before it becomes a regex, and min/max amount filters are compared in minor units.

## Existing data

If the database still contains major-unit amounts from before the money migration, run the manual migration once:

```bash
npm run migrate:money
```

It is marker-protected and transactional. Do not run it against a database that has already been migrated.

## Testing

```bash
npm test                      # all Vitest suites
npx vitest run src/utils/__tests__      # pure unit tests only
npx vitest run tests/integration        # API integration tests (in-memory Mongo replica set)
```

- Unit tests cover money conversion, budget maths, date ranges, and analytics formulas.
- Integration tests boot the real Express app with Supertest against `mongodb-memory-server` (`MongoMemoryReplSet`, so transactions work) and cover auth response safety, demo login/seeding, the OAuth callback redirect, ownership isolation, minor-unit balance storage, type-change rejection, and goal contribution atomicity/race retries.

## Project layout

```text
backend/
├── src/
│   ├── app.ts                 Express app (exported for tests)
│   ├── server.ts              DB connect + listen
│   ├── config/                env, db, passport, constants
│   ├── routes/                one router per domain
│   ├── validators/            Zod request adapters
│   ├── schemas/               request contracts
│   ├── controllers/<domain>/  one exported function per use-case
│   ├── models/                Mongoose schemas
│   ├── middleware/            auth, refresh, error, rate limits
│   ├── utils/                 pagination, JWT, OTP, date ranges, budget math, money
│   ├── lib/                   HMAC/encryption, mail transport and templates
│   ├── scripts/migrations/    one-off data migrations
│   └── types/                 CustomError and request augmentation
├── tests/integration/         Supertest suites
├── @types/                    Express request augmentation
├── package.json
├── tsconfig.json              strict, CommonJS, `@/*` alias
└── vitest.config.mts
```

Request flow: `route → auth middleware → Zod validator → controller → model → response envelope`. Controllers throw domain errors and call `next(error)`; `errorMiddleware` owns the HTTP mapping.
