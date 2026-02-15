# ScamShield

AI-powered job scam checker. Paste a job posting and get an instant trust score with itemized red flags.

## Features

- Paste job post text or URL for instant scam analysis
- Trust score (0-100) with detailed red flag breakdown
- Free anonymous scans — no account required
- Pro tier with unlimited scans, URL scanning, and saved history
- Stripe-powered subscription management

## Tech Stack

- **Frontend:** React + Tailwind CSS (Vite)
- **Backend:** Express.js + Node.js
- **Database:** PostgreSQL (Prisma ORM)
- **Auth:** JWT with httpOnly refresh tokens
- **Payments:** Stripe Checkout + Billing Portal

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL
- Stripe account (test mode)

### Setup

1. Clone the repo:
   ```bash
   git clone git@github.com:bradley1320/scamshield.git
   cd scamshield
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example server/.env
   ```
   Edit `server/.env` with your database URL, JWT secrets, and Stripe keys.

4. Run database migrations:
   ```bash
   npm run db:migrate -w server
   ```

5. Start development servers:
   ```bash
   npm run dev
   ```

   - Frontend: http://localhost:5173
   - Backend: http://localhost:3001
   - Health check: http://localhost:3001/api/health

## Project Structure

```
scamshield/
├── client/          # React frontend
├── server/          # Express backend
├── docs/            # Project spec and reviews
├── .env.example     # Environment template
└── package.json     # Monorepo workspace root
```

## License

MIT
