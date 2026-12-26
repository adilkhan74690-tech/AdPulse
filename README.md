# AdPulse — AI-Powered UGC Ads Video & Image Generator

<img width="1911" height="867" alt="Screenshot 2026-12-26 160525" src="https://github.com/user-attachments/assets/d8de9675-237a-4974-8268-2c2c8442f1c7" />
<img width="1917" height="861" alt="Screenshot 2026-12-26 160546" src="https://github.com/user-attachments/assets/40974942-292d-44e2-9107-0b590b581f12" />



AdPulse is a production-ready, full-stack AI SaaS built on the **PERN stack** (PostgreSQL / Neon, Express.js, React + Vite, Node.js). It enables marketers and founders to generate authentic, creator-style **UGC video ads (3–15s with native audio)** via **Google Gemini Omni 1.2 Flash** (`gemini-omni-1.2-flash`) and photorealistic product creatives with atomic credit billing, asynchronous background processing, cloud media storage, and end-to-end Sentry observability.

---

## Architecture Overview

```text
┌────────────────────┐      JWT / Demo Header       ┌──────────────────────────┐
│  React + Vite UI   │ ───────────────────────────► │   Express 5 REST API     │
│  Tailwind + Lucide │   POST /api/generations      │   @clerk/express         │
│  Clerk + Sentry    │ ◄─────────────────────────── │   Svix + Helmet + CORS   │
└────────────────────┘   202 Accepted { jobId }     └────────────┬─────────────┘
         │                                                       │
         │  GET /api/generations/:id (poll)                      │ BEGIN / COMMIT / ROLLBACK
         ▼                                                       ▼
┌────────────────────┐                              ┌──────────────────────────┐
│  Sentry Browser    │                              │  Neon PostgreSQL (pg)    │
│  ErrorBoundary     │                              │  users · generations     │
└────────────────────┘                              │  credit_transactions     │
                                                    └────────────▲─────────────┘
                                                                 │
                                                    Async Worker │ (setImmediate)
                                                                 ▼
                                                    ┌──────────────────────────┐
                                                    │  @google/genai           │
                                                    │  gemini-omni-1.2-flash   │
                                                    │  (or MOCK_AI_GENERATION) │
                                                    └────────────┬─────────────┘
                                                                 │
                                                    Upload Bytes │ (never PG!)
                                                                 ▼
                                                    ┌──────────────────────────┐
                                                    │  Cloudinary / S3 URL     │
                                                    │  + Sentry tagged alerts  │
                                                    └──────────────────────────┘
```

### Key Production Design Decisions
- **Atomic Credit Transactions (`server/src/services/creditService.js`)**: `POST /api/generations` runs inside a PostgreSQL transaction (`BEGIN` / `COMMIT` / `ROLLBACK`) using a row-locking conditional update (`WHERE id = $2 AND credits_balance >= $1`). Concurrent requests cannot double-spend or drive `credits_balance` below zero (also enforced by a DB `CHECK` constraint).
- **Non-Blocking Async Pipeline (`server/src/services/generationService.js`)**: Requests immediately return `202 Accepted` with `{ jobId, status: 'pending', creditsBalance }` while a background worker executes `pending -> processing -> completed | failed`.
- **Idempotent Auto-Refunds**: If Gemini generation or object storage upload fails, the worker reports to Sentry (tagged with `userId` and `jobId`), transitions the job to `failed` only if still non-terminal (`WHERE status IN ('pending', 'processing')`), credits back the exact `credits_cost`, and inserts a `refund` ledger entry — preventing double-refunds.
- **Svix Webhook Sync (`POST /api/webhooks/clerk`)**: Mounted with `express.raw({ type: 'application/json' })` *before* `express.json()` so cryptographic Svix signatures verify against the exact unparsed body. New users receive **10 free credits** and a `signup_bonus` transaction exactly once (idempotent `ON CONFLICT (id) DO NOTHING`).
- **Media Storage Hygiene**: Raw binary videos and images are **never** stored in PostgreSQL — only HTTPS object storage URLs from Cloudinary (or S3-compatible abstraction).
- **Modern Clerk API**: Uses `clerkMiddleware()` + `getAuth(req)` (not deprecated `requireAuth()`).
- **Portfolio Demo Mode**: Setting `MOCK_AI_GENERATION=true` simulates a ~4-second async delay and returns sample UGC media URLs without burning Gemini API credits. Include `[simulate-fail]` in any prompt while in Demo Mode to watch automatic Sentry logging and atomic credit refund rollback live.

---

## Project Structure

```text
/
├── package.json                  # Workspace convenience scripts
├── client/                       # React 19 + Vite + Tailwind CSS + Lucide Icons
│   ├── .env.example
│   ├── vite.config.js
│   └── src/
│       ├── instrument.js         # Sentry React SDK initialization
│       ├── App.jsx               # Router, ClerkProvider bridge, Sentry ErrorBoundary
│       ├── context/AppContext.jsx
│       ├── lib/                  # api.js, constants.js, format.js
│       ├── components/           # Navbar, StatusBadge, MediaUploader, JobStatusTracker, GenerationCard, ProtectedRoute, ErrorFallback
│       └── pages/                # LandingPage, SignInPage, SignUpPage, DashboardPage, GalleryPage
└── server/                       # Node.js + Express 5 (ES Modules)
    ├── .env.example
    └── src/
        ├── instrument.js         # Sentry Node SDK (loaded via node --import)
        ├── index.js              # Entry point & graceful shutdown
        ├── app.js                # Express middleware, raw webhook mount, routes, Sentry error handler
        ├── config/env.js
        ├── db/
        │   ├── pool.js           # Neon PostgreSQL pg.Pool
        │   ├── schema.sql        # Idempotent schema (users, generations, credit_transactions)
        │   └── migrate.js        # Runs schema.sql inside a transaction
        ├── middleware/           # auth.js, errorHandler.js
        ├── services/             # creditService.js, generationService.js, geminiService.js, storageService.js
        └── routes/               # health.js, webhooks.js, user.js, uploads.js, generations.js
```

---

## Database Schema (Neon PostgreSQL)

Apply the idempotent schema in [`server/src/db/schema.sql`](./server/src/db/schema.sql):

```bash
npm run db:migrate
```

Tables:
1. `users` — `id` (TEXT PK, Clerk user ID), `email` (TEXT UNIQUE), `credits_balance` (INT DEFAULT 10, CHECK >= 0), `plan_tier` (TEXT DEFAULT 'free'), `created_at` (TIMESTAMPTZ)
2. `generations` — `id` (UUID PK), `user_id` (FK -> `users.id`), `type` (`image` | `video`), `prompt`, `reference_image_url`, `output_url`, `aspect_ratio` (`9:16` | `16:9` | `1:1`), `duration_seconds` (3–15), `credits_cost`, `status` (`pending` | `processing` | `completed` | `failed`), `error_message`, `created_at`, `updated_at` (auto-updated via trigger)
3. `credit_transactions` — immutable ledger with `id` (UUID PK), `user_id` (FK -> `users.id`), `generation_id` (UUID FK nullable), `amount` (INT), `reason` (`signup_bonus` | `generation` | `refund` | `purchase`), `created_at`

---

## Environment Variables

### Server (`server/.env`)
Copy `server/.env.example` to `server/.env`:

| Variable | Description |
| --- | --- |
| `PORT` | Express server port (default `5000`) |
| `CLIENT_ORIGIN` | Allowed frontend origin(s), e.g. `http://localhost:5173` |
| `DATABASE_URL` | Neon PostgreSQL pooled connection string (`sslmode=require`) |
| `CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Svix signing secret from Clerk Dashboard (`whsec_...`) |
| `GEMINI_API_KEY` | Google AI Studio / Gemini API key |
| `GEMINI_VIDEO_MODEL` | Video model (default `gemini-omni-1.2-flash`) |
| `GEMINI_IMAGE_MODEL` | Native image model (default `gemini-3.1-flash-image`) |
| `MOCK_AI_GENERATION` | `true` for 4s demo simulation & reviewer demo sessions; `false` for live AI |
| `MOCK_GENERATION_DELAY_MS` | Simulated async delay in ms (default `4000`) |
| `STORAGE_PROVIDER` | `cloudinary` (default) or `s3` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `SENTRY_DSN` | Optional Sentry backend DSN |

### Client (`client/.env`)
Copy `client/.env.example` to `client/.env`:

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Backend URL (e.g. `http://localhost:5000`) |
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk publishable key (optional in Demo Mode) |
| `VITE_SENTRY_DSN` | Optional Sentry frontend DSN |

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm run install:all
   ```

2. **Configure environment files**
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   Fill in your Neon `DATABASE_URL`. For quick local exploration without Gemini/Clerk/Cloudinary keys, keep `MOCK_AI_GENERATION=true`.

3. **Run the idempotent database migration**
   ```bash
   npm run db:migrate
   ```

4. **Start backend and frontend (in separate terminals)**
   ```bash
   # Terminal 1 — Express API (with Sentry ESM --import instrumentation)
   npm run dev:server

   # Terminal 2 — React + Vite Studio
   npm run dev:client
   ```

5. **Open the app**
   - Landing Page: `http://localhost:5173`
   - Click **Try Interactive Demo** to test the full `POST /api/generations` (`202`) -> background worker -> polling -> credit ledger flow
   - API Health Check: `http://localhost:5000/api/health`

---

## API Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | DB latency & runtime feature flags |
| `POST` | `/api/webhooks/clerk` | Svix signature | Syncs `user.created` (+10 credits), `user.updated`, `user.deleted` |
| `GET` | `/api/me` | Clerk / Demo* | User profile, `credits_balance`, and recent `credit_transactions` |
| `POST` | `/api/uploads/image` | Clerk / Demo* | Upload optional reference product image (`multipart/form-data`, max 8 MB) |
| `POST` | `/api/generations` | Clerk / Demo* | Atomic debit + queue async job; returns `202 Accepted` immediately |
| `GET` | `/api/generations` | Clerk / Demo* | Paginated user history (`?type=video|image&status=...`) |
| `GET` | `/api/generations/:id` | Clerk / Demo* | Polling endpoint enforcing ownership (`WHERE id = $1 AND user_id = $2`) |

*\*Demo sessions (`X-Demo-Session: true`) are strictly disabled when `MOCK_AI_GENERATION=false`.*

---

## Testing Credit Refunds in Demo Mode
With `MOCK_AI_GENERATION=true`:
1. Open `/dashboard` and submit any prompt containing `[simulate-fail]`.
2. Credits are debited immediately on `202 Accepted`.
3. After ~4 seconds the background worker fails, logs to Sentry, atomically refunds the exact cost, and updates the live UI status + credit balance + ledger table.
