# Skeptik

Paste a job posting, get a trust score with itemized red flags. Live at
[www.skeptik.app](https://www.skeptik.app).

![A scan result: a trust score of 45, High Risk, with four flags and the sentence behind each](docs/scan-result.png)

*The posting is one of the made-up scam examples in `datasets/modern-scams-2025.json`, scored by
the scanner in this repo.*

## What it actually does

Skeptik matches pasted job-posting text against a set of scam patterns — 22 keyword rules plus
6 structural heuristics — and returns a score from 0 to 100, a verdict, and the specific flags
that fired with the sentence that triggered each one.

**There is no machine learning and no LLM.** It is regex. That was a deliberate choice: the
analysis is transparent, auditable, costs nothing to run, and returns instantly. It also means
the limits are real and worth stating plainly:

- Measured against the EMSCAD corpus (17,880 postings), it detects **~13%** of known scams at a
  **1.5%** false positive rate.
- Against 30 hand-written 2025-era scams following current FTC-reported patterns, it catches **80%**.
- The gap is impersonation. Roughly 80% of scams in the corpus are copied or lightly edited
  legitimate postings, where nothing in the text is anomalous. No regex can catch those.

The product is therefore framed as decision support, not a verdict. A clean result reports
"no known scam patterns matched" rather than declaring a posting safe.

Regression suites live in `datasets/` — `run-emscad-regression.js` and `run-modern-scams.js`.
Run both after any rule change.

## Features

- Paste job posting text (up to 15,000 characters) for instant analysis
- Trust score with a per-flag breakdown, severity, and quoted evidence
- Free — 25 scans per day, enforced server-side
- Email/password or Google sign-in, optional TOTP two-factor
- Scan history with filters, charts, and CSV export
- Shareable read-only result links, which deliberately exclude the pasted text

## Tech Stack

- **Frontend:** React 19 + Vite 7 + Tailwind CSS v4 — deployed on Vercel
- **Backend:** Express 4 + Node 20 — deployed on Railway
- **Database:** PostgreSQL via Prisma
- **Auth:** JWT access tokens with rotating httpOnly refresh cookies
- **Email:** Resend (verification, password reset)
- **Monitoring:** Sentry

## Getting Started

### Prerequisites

- Node.js 20 (see `.node-version`), which is what Railway runs. Vercel builds the client on
  Node 24, so CI tests each workspace on the runtime that actually builds it.
- PostgreSQL

### Setup

1. Clone the repo:
   ```bash
   git clone git@github.com:bradley1320/skeptik.git
   cd skeptik
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   Fill in `DATABASE_URL` and generate three **distinct** JWT secrets. `JWT_2FA_SECRET` must
   differ from `JWT_ACCESS_SECRET` — if it does not, a two-factor temp token would be usable as
   a full access token, and the server refuses to boot in production when they match.

4. Apply database migrations:
   ```bash
   npm run db:deploy -w server
   ```

5. Start development servers:
   ```bash
   npm run dev
   ```

   - Frontend: http://localhost:5173
   - Backend: http://localhost:3001
   - Health check: http://localhost:3001/api/health

### Tests

```bash
npm test --workspaces    # server (jest) and client (vitest)
```

## Project Structure

```
skeptik/
├── client/          # React frontend
│   └── .env.example # Client environment template
├── server/          # Express backend
│   ├── .env.example # Server environment template
│   └── prisma/SCHEMA_DRIFT.md  # Objects the live database still has and the schema does not
├── datasets/        # Scanner regression suites and the measured baseline
├── docs/            # Running costs and the screenshot above
└── package.json     # Monorepo workspace root
```

## License

MIT
