# Expensio API

The backend for Expensio, a personal-finance app: transactions, a derived balance, analytics, monthly budgets, and savings goals.

It is a **modular monolith** built with Express 5 and MongoDB. Every response uses one envelope, every request is validated with Zod, and balance-changing writes run in a Mongo session so the ledger and the cached balance stay consistent.

## Stack

- Node.js + Express 5
- TypeScript (strict, CommonJS)
- MongoDB / Mongoose 9
- Zod 4
- JWT access tokens + HttpOnly refresh cookie
- Passport (Google OAuth 2.0)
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

On startup the app connects to MongoDB and seeds the 31 default categories if no defaults exist. Seeding is idempotent, so restarts do not duplicate them.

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
| `STREAM_KEY_SECRET`      | No               | Legacy starter-template encryption helper; unused by shipped routes.                  |

The defaults in `src/config/env.ts` are for local development. Provide real secrets in production.

## Scripts

| Command                    | What it does                                                    |
| -------------------------- | --------------------------------------------------------------- |
| `npm run dev`              | `ts-node-dev` with `@/` path mapping and restart on change.     |
| `npm run build`            | `tsc && tsc-alias` — emits `dist/` and rewrites the `@/` alias. |
| `npm start`                | Runs the compiled server from `dist/app.js`.                    |
| `npm run migrate:category` | One-off category migration in `src/scripts/migrations/`.        |
| `npx tsc --noEmit`         | Typecheck without emitting.                                     |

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
- Refresh token: `refreshToken` cookie, `HttpOnly`, scoped to `/api/v1/auth`, 30 days.
- The client refreshes an expired access token with `POST /auth/refresh-token`.
- Tokens carry a `type` claim, so a refresh token cannot be used as an access token.

Listing endpoints accept `page` (default `1`) and `count` (default `20`, max `100`). `GET /transaction` returns `transactions` plus a `pagination` object (`currentPage`, `prevPage`, `nextPage`, `maxPage`, `count`, `totalItems`).

## Modules

| Module      | Base path      | Endpoints | Highlights                                                                         |
| ----------- | -------------- | --------- | ---------------------------------------------------------------------------------- |
| Auth        | `/auth`        | 10        | Register, login, logout, refresh, Google OAuth, email verification, password reset |
| User        | `/user`        | 2         | Current profile, current balance                                                   |
| Category    | `/category`    | 6         | List by type, CRUD, seed defaults                                                  |
| Transaction | `/transaction` | 8         | CRUD, filters + pagination, totals, cashflow, analytics                            |
| Budget      | `/budget`      | 6         | Monthly CRUD, suggestions from history, move money                                 |
| Goal        | `/goal`        | 5         | CRUD, contributions, derived progress                                              |

Selected routes:

```text
POST   /auth/register
POST   /auth/login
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

- **Balance is a materialised view of the ledger.** Create, update, and delete adjust `user.balance` and the transaction in one Mongo session.
- **Category data is snapshotted into transactions.** Renaming or deleting a category does not rewrite financial history.
- **Budget `spent` is never stored.** It is aggregated from transactions on every read, so edits and deletes cannot leave a stale number.
- **Goal contributions are expenses.** A contribution debits the balance and creates an `Expense` in the `savings` category with `goalId`, so it appears in the ledger and analytics.
- **One budget per month.** A unique `{ user, periodStart }` index enforces it.

## Project layout

```text
backend/
├── src/
│   ├── app.ts                 composition root
│   ├── config/                env, db, passport, constants
│   ├── routes/                one router per domain
│   ├── validators/            Zod request adapters
│   ├── schemas/               request contracts
│   ├── controllers/<domain>/  one exported function per use-case
│   ├── models/                Mongoose schemas
│   ├── middleware/            auth, refresh, error
│   ├── utils/                 pagination, JWT, OTP, date ranges, budget math
│   ├── lib/                   HMAC/encryption, mail transport and templates
│   ├── scripts/migrations/    one-off data migrations
│   └── types/                 CustomError and request augmentation
├── @types/                    Express request augmentation
├── package.json
└── tsconfig.json              strict, CommonJS, `@/*` alias
```

Request flow: `route → auth middleware → Zod validator → controller → model → response envelope`. Controllers throw domain errors and call `next(error)`; `errorMiddleware` owns the HTTP mapping.
