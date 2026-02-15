# ScamShield — Project Specification

> **Single source of truth for the ScamShield project.**
> All implementation decisions reference this document. No scope creep — if it's not in here, it waits.
>
> **Revision 2** — Updated after peer review by ChatGPT, Grok, DeepSeek, and Gemini (2026-02-14).
> Changes marked with `[R2]` for traceability.

---

## 1. Purpose

ScamShield is a web-based SaaS application that helps job seekers determine whether a job posting is a scam. Users paste a job listing (text or URL) and receive an instant trust score with itemized red flags.

**Target users:** Job seekers, career coaches, workforce development organizations.

**Core value proposition:** Free, instant job scam analysis — no app install, no account required to try it.

---

## 2. Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Backend | Node.js + Express | Full-stack JS, large ecosystem, pairs with React |
| Frontend | React + Tailwind CSS | Fast UI development, utility-first styling |
| Database | PostgreSQL | Production-ready, concurrent users, free managed hosting |
| ORM | Prisma | Type-safe queries, easy migrations, works great with Postgres |
| Auth | JWT (access + refresh tokens) | Refresh tokens stored server-side for revocation `[R2]` |
| Payments | Stripe Checkout + Billing Portal | Industry standard, handles subscriptions, minimal custom UI |
| Scam Engine | Rule-based scoring | No external AI dependency, free to run, deterministic results |
| Deployment | Railway or Render | Free/cheap tiers, managed Postgres included, easy deploys |
| Monorepo | Yes (npm workspaces) | Shared types between client/server, single repo |

---

## 3. Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                    FRONTEND                          │
│              React + Tailwind CSS                    │
│                                                     │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Landing   │  │  Dashboard   │  │  Auth Pages  │  │
│  │ Page +    │  │  (history,   │  │  (login,     │  │
│  │ Anon Scan │  │  settings)   │  │  signup)     │  │
│  └─────┬─────┘  └──────┬───────┘  └──────┬───────┘  │
│        └───────────────┼──────────────────┘          │
│                        │ HTTP/REST                   │
└────────────────────────┼─────────────────────────────┘
                         │
┌────────────────────────┼─────────────────────────────┐
│                    BACKEND                           │
│              Express.js + Node.js                    │
│                                                     │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │ Auth      │  │  Scanner     │  │  Payments    │  │
│  │ Module    │  │  Module      │  │  Module      │  │
│  └─────┬─────┘  └──────┬───────┘  └──────┬───────┘  │
│        └───────────────┼──────────────────┘          │
│                        │ Prisma ORM                  │
└────────────────────────┼─────────────────────────────┘
                         │
┌────────────────────────┼─────────────────────────────┐
│                  PostgreSQL                          │
│   users | scans | subscriptions | refresh_tokens     │
└──────────────────────────────────────────────────────┘
```

---

## 4. Project Structure

```
scamshield/
├── client/                       # React frontend
│   ├── public/
│   ├── src/
│   │   ├── components/           # Reusable UI components
│   │   │   ├── Layout.jsx
│   │   │   ├── Navbar.jsx
│   │   │   ├── ScanForm.jsx
│   │   │   ├── ScanResult.jsx
│   │   │   └── ProtectedRoute.jsx
│   │   ├── pages/                # Route-level pages
│   │   │   ├── Landing.jsx
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Signup.jsx
│   │   │   ├── Settings.jsx
│   │   │   └── Pricing.jsx
│   │   ├── services/             # API client functions
│   │   │   ├── api.js            # Axios instance + interceptors
│   │   │   ├── auth.js
│   │   │   ├── scanner.js
│   │   │   └── payments.js
│   │   ├── hooks/                # Custom React hooks
│   │   │   ├── useAuth.js
│   │   │   └── useScan.js
│   │   ├── context/              # React context providers
│   │   │   └── AuthContext.jsx
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
│
├── server/                       # Express backend
│   ├── src/
│   │   ├── modules/              # Feature modules (loose coupling)
│   │   │   ├── auth/
│   │   │   │   ├── auth.router.js
│   │   │   │   ├── auth.controller.js
│   │   │   │   ├── auth.service.js
│   │   │   │   └── auth.test.js
│   │   │   ├── scanner/
│   │   │   │   ├── scanner.router.js
│   │   │   │   ├── scanner.controller.js
│   │   │   │   ├── scanner.service.js
│   │   │   │   ├── scanner.rules.js    # Red flag rule definitions
│   │   │   │   ├── scanner.scraper.js  # URL scraping logic
│   │   │   │   └── scanner.test.js
│   │   │   ├── payments/
│   │   │   │   ├── payments.router.js
│   │   │   │   ├── payments.controller.js
│   │   │   │   ├── payments.service.js
│   │   │   │   ├── payments.webhook.js # Stripe webhook handler
│   │   │   │   └── payments.test.js
│   │   │   └── users/
│   │   │       ├── users.router.js
│   │   │       ├── users.controller.js
│   │   │       ├── users.service.js
│   │   │       └── users.test.js
│   │   ├── middleware/
│   │   │   ├── authenticate.js   # JWT verification
│   │   │   ├── optionalAuth.js   # Auth if token present, anonymous otherwise
│   │   │   ├── rateLimiter.js    # Tier-based rate limiting
│   │   │   └── errorHandler.js   # Global error handling
│   │   ├── config/
│   │   │   └── index.js          # Environment config loader
│   │   ├── utils/
│   │   │   ├── responses.js      # Standardized API responses
│   │   │   └── sanitize.js       # [R2] Input sanitization helpers
│   │   ├── app.js                # Express app setup
│   │   └── index.js              # Server entry point
│   ├── prisma/
│   │   └── schema.prisma         # Database schema
│   ├── package.json
│   └── jest.config.js
│
├── docs/
│   ├── SPEC.md                   # This file (source of truth)
│   ├── review-chatgpt.md         # Peer review archive
│   ├── review-gemini.md
│   ├── review-grok.md
│   └── review-deepseek.md
├── .env.example                  # Template for environment variables
├── .gitignore
├── LICENSE
├── README.md
└── package.json                  # Root workspace config
```

---

## 5. Module Specifications

### 5.1 Scanner Module (Core)

The heart of ScamShield. Analyzes job postings for scam indicators.

**Interface:**
```javascript
// scanner.service.js
class ScannerService {
  /**
   * Analyze job posting text for scam indicators.
   * @param {string} text - Raw job posting text (max 50,000 characters) [R2]
   * @returns {ScanResult} - Trust score + red flags
   */
  analyzeText(text) {}

  /**
   * Fetch job posting from URL, then analyze.
   * @param {string} url - URL of job posting (must pass SSRF validation) [R2]
   * @returns {ScanResult} - Trust score + red flags
   */
  analyzeUrl(url) {}
}
```

**ScanResult shape:**
```javascript
{
  trustScore: 72,              // 0-100 (0 = definite scam, 100 = looks legit)
  verdict: "suspicious",       // "safe" | "suspicious" | "likely_scam" | "scam" | "inconclusive" [R2]
  flags: [
    {
      rule: "urgency_language",
      severity: "medium",      // "low" | "medium" | "high" | "critical" [R2]
      description: "Posting uses urgency tactics: 'Apply immediately! Limited spots!'",
      evidence: "Apply immediately! Limited spots!"
    }
  ],
  metadata: {
    inputType: "text",         // "text" | "url"
    analyzedAt: "2026-02-14T...",
    rulesChecked: 12,
    flagsFound: 3
  }
}
```

**Red Flag Rules:**

| Rule ID | Severity | What it checks |
|---------|----------|---------------|
| `urgency_language` | medium | "apply now," "limited time," "act fast," ASAP pressure |
| `unrealistic_salary` | high | Keyword patterns: "$5000/week," "six figures no experience," "earn $X from home" with unrealistic amounts `[R2]` |
| `personal_info_request` | critical | Asks for SSN, bank details, ID, or credit card `[R2]` |
| `upfront_payment` | critical | Requires payment for training, equipment, or background check `[R2]` |
| `vague_company` | medium | No company name found, or only generic description ("fast-growing company") `[R2]` |
| `generic_email` | medium | Recruiter uses gmail/yahoo/hotmail instead of company domain |
| `no_interview` | medium | Guaranteed hire, no interview mentioned |
| `too_good_to_be_true` | high | "Work from home, $5000/week, no experience needed" combination patterns `[R2]` |
| `missing_requirements` | low | No qualifications or skills listed at all |
| `poor_formatting` | low | Excessive caps, emojis, or unprofessional formatting |
| `suspicious_url` | medium | URL doesn't match claimed company, uses URL shorteners |
| `contact_mismatch` | medium | Contact info doesn't match the company claimed |

**`[R2]` Scoring algorithm (revised):**
- Start at 100 (fully trusted)
- Severity deductions: low = -5, medium = -10, high = -20
- **Critical override:** Any flag with severity `critical` immediately forces score to 0 and verdict to `scam` regardless of other flags
- Each rule fires at most once (no duplicate deductions from the same rule)
- Floor at 0
- Verdict thresholds: >= 80 safe, 60-79 suspicious, 40-59 likely_scam, < 40 scam

**`[R2]` URL Scraper Safety (SSRF Protection):**

The scraper MUST enforce these rules before fetching any URL:
- Only allow `http://` and `https://` schemes
- Block private/internal IP ranges: `10.x.x.x`, `172.16-31.x.x`, `192.168.x.x`, `127.x.x.x`, `169.254.x.x`
- Block `localhost` and `0.0.0.0`
- Resolve DNS first, then re-check the resolved IP against the blocklist (prevents DNS rebinding)
- Set timeout: 10 seconds max
- Set max response size: 2MB
- Disable following redirects to private addresses
- Set a descriptive User-Agent header

**`[R2]` Scrape Failure Handling:**

When URL scraping fails, the scanner MUST NOT return a trust score. Instead:
- Timeout / connection error → return verdict `inconclusive` with message "Could not reach this URL"
- HTTP 403/404 → return verdict `inconclusive` with message "Page blocked or not found — try pasting the text instead"
- Empty or unparseable content → return verdict `inconclusive` with message "Could not extract job posting content"
- The scan MUST NOT count against the user's monthly limit if verdict is `inconclusive`

### 5.2 Auth Module

**Interface:**
```javascript
// auth.service.js
class AuthService {
  /**
   * Register a new user. Email is normalized (lowercased, trimmed) before storage. [R2]
   * @param {string} email
   * @param {string} password
   * @returns {User + tokens}
   */
  register(email, password) {}

  /**
   * Authenticate existing user.
   * @param {string} email
   * @param {string} password
   * @returns {User + tokens}
   */
  login(email, password) {}

  /**
   * Issue new access token using refresh token.
   * Validates against stored RefreshToken record. [R2]
   * @param {string} refreshToken
   * @returns {tokens}
   */
  refresh(refreshToken) {}

  /**
   * Invalidate refresh token by deleting its DB record. [R2]
   * @param {string} refreshToken
   */
  logout(refreshToken) {}
}
```

**`[R2]` Token strategy (revised):**
- Access token: 15 min expiry, stored in a JS variable in memory (not localStorage, not sessionStorage)
- Refresh token: 7 day expiry, stored in httpOnly cookie with `SameSite=Strict` and `Secure` flag
- Refresh tokens are stored server-side in the `RefreshToken` model — logout deletes the record, making the token invalid
- **Auth rehydration:** On app load, the `AuthContext` must call `/api/auth/refresh` using the httpOnly cookie to get a fresh access token. This handles page refreshes without logging the user out.
- Passwords hashed with bcrypt (12 salt rounds)
- Emails normalized: `trim() + toLowerCase()` before any storage or lookup

### 5.3 Payments Module

**Interface:**
```javascript
// payments.service.js
class PaymentsService {
  /**
   * Create Stripe Checkout session for subscription.
   * @param {string} userId
   * @param {string} plan - "pro"
   * @returns {string} checkoutUrl
   */
  createCheckoutSession(userId, plan) {}

  /**
   * Create Stripe Billing Portal session.
   * @param {string} userId
   * @returns {string} portalUrl
   */
  createPortalSession(userId) {}

  /**
   * Handle Stripe webhook events.
   * MUST verify signature using stripe.webhooks.constructEvent() with raw body. [R2]
   * MUST store processed event IDs to prevent replay/duplicate processing. [R2]
   * MUST wrap subscription updates in a Prisma transaction. [R2]
   * @param {Buffer} rawBody - Raw request body (NOT parsed JSON)
   * @param {string} signature - Stripe-Signature header
   */
  handleWebhook(rawBody, signature) {}

  /**
   * Check if user has active Pro subscription.
   * Derived from Subscription.status, NOT User.tier. [R2]
   * @param {string} userId
   * @returns {boolean}
   */
  isProUser(userId) {}
}
```

**`[R2]` Webhook implementation requirements:**
- The webhook route (`/api/webhooks/stripe`) MUST use `express.raw()` middleware, NOT `express.json()`
- Verify every event with `stripe.webhooks.constructEvent(rawBody, sig, STRIPE_WEBHOOK_SECRET)`
- Store processed `event.id` values in the `ProcessedEvent` model to prevent duplicate processing
- All database updates from webhooks MUST use `prisma.$transaction()` for atomicity
- Required webhook events to handle:
  - `checkout.session.completed` → create Subscription, update User.tier to PRO
  - `customer.subscription.updated` → sync Subscription status, update User.tier accordingly
  - `customer.subscription.deleted` → delete Subscription, set User.tier to FREE
  - `invoice.payment_failed` → set Subscription status to `past_due`

**Tier limits:**
| Feature | Free | Pro ($9/month) |
|---------|------|----------------|
| Scans per month | 5 | Unlimited |
| Scan history | No | Yes |
| URL scanning | No | Yes |
| Detailed analysis | Basic flags only | Full breakdown |

### 5.4 Users Module

**Interface:**
```javascript
// users.service.js
class UsersService {
  getProfile(userId) {}
  updateProfile(userId, data) {}

  /**
   * Delete account. [R2] Must follow this order:
   * 1. Cancel Stripe subscription (if exists) via Stripe API
   * 2. Wait for cancellation confirmation
   * 3. Delete all user records (cascade handles scans, subscription, refresh tokens)
   */
  deleteAccount(userId) {}

  getScanHistory(userId, pagination) {}
}
```

---

## 6. Data Models (Prisma Schema)

```prisma
model User {
  id                 String         @id @default(cuid())
  email              String         @unique
  passwordHash       String
  tier               Tier           @default(FREE)
  stripeCustomerId   String?        @unique
  createdAt          DateTime       @default(now())
  updatedAt          DateTime       @updatedAt

  scans              Scan[]
  subscription       Subscription?
  refreshTokens      RefreshToken[]

  // [R2] tier is updated by webhook handlers and serves as a cache.
  // Authoritative source is Subscription.status — tier must always be
  // updated inside the same transaction as subscription changes.
}

// [R2] Server-side refresh token storage for secure logout/revocation
model RefreshToken {
  id          String   @id @default(cuid())
  token       String   @unique
  userId      String
  expiresAt   DateTime
  createdAt   DateTime @default(now())

  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([expiresAt])
}

model Scan {
  id            String    @id @default(cuid())
  userId        String?
  inputType     InputType
  inputText     String?
  inputUrl      String?
  trustScore    Int
  verdict       Verdict
  flags         Json      // Array of flag objects
  metadata      Json      // Analysis metadata
  createdAt     DateTime  @default(now())

  user          User?     @relation(fields: [userId], references: [id], onDelete: Cascade)

  // [R2] Indexes for scan history pagination and usage counting
  @@index([userId])
  @@index([createdAt])
  @@index([userId, createdAt])
}

model Subscription {
  id                    String             @id @default(cuid())
  userId                String             @unique
  stripeSubscriptionId  String             @unique
  plan                  String             @default("pro")
  status                SubscriptionStatus @default(ACTIVE)
  currentPeriodStart    DateTime
  currentPeriodEnd      DateTime
  createdAt             DateTime           @default(now())
  updatedAt             DateTime           @updatedAt

  user                  User               @relation(fields: [userId], references: [id], onDelete: Cascade)
}

// [R2] Prevent duplicate webhook processing
model ProcessedEvent {
  id          String   @id @default(cuid())
  eventId     String   @unique    // Stripe event ID
  processedAt DateTime @default(now())
}

enum Tier {
  FREE
  PRO
}

enum InputType {
  TEXT
  URL
}

// [R2] Added INCONCLUSIVE for scrape failures
enum Verdict {
  SAFE
  SUSPICIOUS
  LIKELY_SCAM
  SCAM
  INCONCLUSIVE
}

// [R2] Proper enum for subscription status instead of raw string
enum SubscriptionStatus {
  ACTIVE
  CANCELED
  PAST_DUE
}
```

**`[R2]` Usage tracking — scan count enforcement:**

Do NOT use a mutable `scanCount` counter on the User model. Instead, count usage dynamically:
```sql
SELECT COUNT(*) FROM "Scan"
WHERE "userId" = $1
AND "createdAt" >= date_trunc('month', CURRENT_TIMESTAMP)
AND "verdict" != 'INCONCLUSIVE'
```
This avoids race conditions, doesn't need a reset mechanism, and naturally excludes failed scans. The query is fast thanks to the `@@index([userId, createdAt])` index.

**`[R2]` Input validation rules (enforced in service layer):**
- If `inputType` is `TEXT`, then `inputText` must be non-null and `inputUrl` must be null
- If `inputType` is `URL`, then `inputUrl` must be non-null and `inputText` may contain the scraped text
- Enforce in service layer before `prisma.scan.create()`

---

## 7. API Endpoints

### Public (no auth required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | `[R2]` Health check — returns `{ status: "ok", db: "connected" }` after querying DB |
| POST | `/api/scan` | Anonymous scan (text only, rate limited) |
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/refresh` | Refresh access token (reads httpOnly cookie) |

### Protected (auth required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/scan/pro` | Authenticated scan (text + URL, history saved) |
| GET | `/api/scans` | Get scan history (paginated: `?page=1&limit=10`) `[R2]` |
| GET | `/api/scans/:id` | Get single scan result |
| GET | `/api/users/me` | Get current user profile |
| PATCH | `/api/users/me` | Update profile |
| DELETE | `/api/users/me` | Delete account (cancels Stripe first) `[R2]` |
| POST | `/api/auth/logout` | Logout (deletes refresh token from DB) `[R2]` |

### Payments (auth required)
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/payments/checkout` | Create Stripe checkout session |
| POST | `/api/payments/portal` | Create Stripe billing portal session |
| POST | `/api/webhooks/stripe` | Stripe webhook (raw body, verified by signature) `[R2]` |

### `[R2]` Rate Limits
| Tier | Limit | Enforcement |
|------|-------|-------------|
| Anonymous | 3 scans/day (by IP) | `express-rate-limit` with memory store (single instance acknowledged) |
| Free account | 5 scans/month | Counted from `Scan.createdAt` via DB query (atomic, no race conditions) |
| Pro account | Unlimited | No limit enforced |

**`[R2]` When a free user hits their limit:**
- The `rateLimiter` middleware checks usage BEFORE processing the scan
- Returns HTTP `429 Too Many Requests` with body: `{ error: "MONTHLY_LIMIT_REACHED", message: "You've used all 5 free scans this month. Upgrade to Pro for unlimited scans.", upgradeUrl: "/pricing" }`
- The scan is never processed and does not count

### `[R2]` Input Size Limits
| Limit | Value |
|-------|-------|
| JSON body size | `express.json({ limit: "100kb" })` |
| Scan text max length | 50,000 characters (validated in service layer) |
| URL fetch max response | 2MB |
| URL fetch timeout | 10 seconds |

### `[R2]` CORS Configuration
```javascript
cors({
  origin: process.env.CLIENT_URL,  // Exact origin, not wildcard
  credentials: true,               // Required for httpOnly cookies
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
})
```
- `SameSite=Strict` on refresh token cookie
- `Secure=true` in production (HTTPS only)

### `[R2]` Standardized Error Responses
All API errors follow this shape:
```javascript
{
  error: "ERROR_CODE",           // Machine-readable code
  message: "Human-readable description",
  details: {}                    // Optional additional info
}
```
Common codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `MONTHLY_LIMIT_REACHED`, `RATE_LIMITED`, `SCAN_INCONCLUSIVE`, `INTERNAL_ERROR`

---

## 8. Configuration

### .env.example
```env
# Server
NODE_ENV=development
PORT=3001

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/scamshield

# Auth
JWT_ACCESS_SECRET=change-me-access-secret
JWT_REFRESH_SECRET=change-me-refresh-secret

# Stripe
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRO_PRICE_ID=price_...

# Client
VITE_API_URL=http://localhost:3001/api

# [R2] CORS
CLIENT_URL=http://localhost:5173
```

---

## 9. Implementation Phases

### Phase 0: Project Foundation
**Goal:** Repo, tooling, and project skeleton — nothing runs yet, but everything is wired up.

**Tasks:**
- [ ] Initialize Git repo + GitHub remote (private, SSH)
- [ ] Create monorepo structure with npm workspaces
- [ ] Set up server: Express app skeleton, config loader, error handler, CORS, helmet, body size limits `[R2]`
- [ ] Set up client: Vite + React + Tailwind skeleton
- [ ] Set up Prisma with PostgreSQL connection
- [ ] Create .env.example, .gitignore, README.md, LICENSE
- [ ] Add input sanitization utility (`utils/sanitize.js`) `[R2]`
- [ ] Verify both client and server start without errors

**Gate criteria:**
- `npm install` succeeds from root
- `npm run dev:server` starts Express on port 3001
- `GET /api/health` returns `{ status: "ok", db: "connected" }` after querying the database `[R2]`
- `npm run dev:client` starts React on port 5173, renders a "ScamShield" placeholder
- Prisma connects to PostgreSQL successfully
- Repo pushed to GitHub

---

### Phase 1: Database + Scam Engine
**Goal:** Core scanning logic works from the command line / tests. No API yet.

**Tasks:**
- [ ] Define Prisma schema (all models from Section 6, including RefreshToken and ProcessedEvent) `[R2]`
- [ ] Run initial migration
- [ ] Build scanner rules engine (all 12 rules from spec, including critical severity) `[R2]`
- [ ] Build scoring algorithm with critical override logic `[R2]`
- [ ] Build URL scraper with SSRF protection (cheerio/axios based) `[R2]`
- [ ] Build scrape failure handling (inconclusive verdicts) `[R2]`
- [ ] Curate test fixtures: 5+ known scam postings + 5+ legit postings `[R2]`
- [ ] Write tests for scanner module (at least 15 test cases: known scams, legit postings, critical flags, scrape failures, SSRF attempts) `[R2]`

**Agent team split:**
- Agent A: Prisma schema + migration
- Agent B: Scanner rules engine + scoring (including critical override)
- Agent C: URL scraper (with SSRF protection) + scanner tests

**Gate criteria:**
- All migrations run cleanly
- Scanner correctly identifies known scam postings (test with curated examples)
- Scanner gives high trust score to legit postings
- **Critical flags (personal_info_request, upfront_payment) force score to 0 and verdict to "scam"** `[R2]`
- URL scraper successfully extracts text from at least 3 job sites (Indeed, LinkedIn, generic)
- **SSRF attempts (localhost, private IPs, metadata endpoints) are blocked** `[R2]`
- **Scrape failures return "inconclusive" verdict, not "safe"** `[R2]`
- All tests pass

---

### Phase 2: Auth + API
**Goal:** Backend API is fully functional. Can register, login, scan, and get results via curl/Postman.

**Tasks:**
- [ ] Build auth module (register, login, refresh, logout) with server-side refresh token storage `[R2]`
- [ ] Build JWT middleware (authenticate + optionalAuth)
- [ ] Build scanner API endpoints (public + protected) with input size validation `[R2]`
- [ ] Build users API endpoints (including account deletion with Stripe cancellation) `[R2]`
- [ ] Build rate limiter middleware (tier-based, count from Scan.createdAt) `[R2]`
- [ ] Standardized error responses `[R2]`
- [ ] Input sanitization on all text inputs `[R2]`
- [ ] Write API tests

**Agent team split:**
- Agent A: Auth module + JWT middleware + refresh token storage
- Agent B: Scanner + Users API endpoints + input validation
- Agent C: Rate limiter + error handling + sanitization + tests

**Gate criteria:**
- Can register and login via API
- JWT tokens issued and validated correctly
- **Refresh token issues new access token** `[R2]`
- **Logout invalidates refresh token (subsequent refresh fails)** `[R2]`
- Anonymous scan works (POST `/api/scan` with text)
- Authenticated scan works and saves to history
- Rate limiting enforces tier limits
- **Free user hitting limit gets 429 with upgrade prompt** `[R2]`
- **Oversized input (>100KB body, >50K char text) is rejected** `[R2]`
- All tests pass

---

### Phase 3: Frontend — Landing + Scan
**Goal:** Users can visit the site, paste a job posting, and get a scam analysis. No auth UI yet.

**Tasks:**
- [ ] Build landing page (hero, how it works, pricing preview, CTA)
- [ ] Build ScanForm component (text input + URL input toggle)
- [ ] Build ScanResult component (trust score display, red flags list, verdict badge, inconclusive state) `[R2]`
- [ ] Wire up API client (axios instance with credentials for cookies) `[R2]`
- [ ] Connect scan form to backend
- [ ] Responsive design (mobile-friendly)

**Agent team split:**
- Agent A: Landing page layout + styling
- Agent B: ScanForm + ScanResult components (including inconclusive handling)
- Agent C: API client + integration wiring

**Gate criteria:**
- Landing page renders and looks professional
- User can paste text, submit, and see results
- Trust score, verdict, and red flags display correctly
- **Inconclusive results show helpful message ("try pasting text instead")** `[R2]`
- Works on mobile viewport
- No console errors

---

### Phase 4: Frontend — Auth + Dashboard
**Goal:** Users can create accounts, log in, and see their scan history.

**Tasks:**
- [ ] Build auth pages (Login, Signup)
- [ ] Build AuthContext + useAuth hook with silent refresh on app load `[R2]`
- [ ] Build ProtectedRoute component
- [ ] Build Dashboard page (scan history list with pagination) `[R2]`
- [ ] Build Settings page (profile, account deletion with confirmation)
- [ ] Build Navbar (conditional auth state)
- [ ] Wire up auth flow end-to-end

**Agent team split:**
- Agent A: Auth pages + AuthContext (with silent refresh rehydration)
- Agent B: Dashboard + scan history
- Agent C: Settings + Navbar + routing

**Gate criteria:**
- Can sign up, log in, and log out
- **Page refresh does NOT log user out (silent refresh works)** `[R2]`
- Dashboard shows scan history for logged-in user
- Protected routes redirect to login when unauthenticated
- Token refresh works silently
- Settings page allows profile update and account deletion
- **Account deletion cancels Stripe subscription if active** `[R2]`

---

### Phase 5: Stripe Integration
**Goal:** Users can subscribe to Pro, and tier limits are enforced.

**Tasks:**
- [ ] Set up Stripe test mode (products, prices)
- [ ] Build payments module (checkout, portal, webhook handler with raw body + signature verification) `[R2]`
- [ ] Implement ProcessedEvent deduplication for webhooks `[R2]`
- [ ] Build Pricing page in frontend
- [ ] Add upgrade prompts when free limits hit
- [ ] Webhook handles: checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.payment_failed `[R2]`
- [ ] Test full subscription lifecycle

**Agent team split:**
- Agent A: Stripe backend (checkout, portal, webhooks with signature verification + idempotency)
- Agent B: Pricing page + upgrade prompts in frontend

**Gate criteria:**
- Can complete Stripe test checkout and get Pro access
- Webhook correctly updates user tier in database (inside transaction) `[R2]`
- **Duplicate webhook delivery is handled (same event ID processed only once)** `[R2]`
- Free users blocked after 5 scans/month
- Pro users get unlimited scans + URL scanning + history
- Billing portal accessible for subscription management
- Subscription cancellation downgrades user to Free
- **Past due subscription blocks Pro features** `[R2]`

---

### Phase 6: Polish + Deploy
**Goal:** Production-ready, deployed, and accessible at a public URL.

**Tasks:**
- [ ] Security audit (CORS origins locked down, helmet configured, input sanitization verified, SSRF protection verified) `[R2]`
- [ ] Environment config for production (env vars via platform dashboard, NOT .env files) `[R2]`
- [ ] Deploy backend to Railway/Render
- [ ] Deploy frontend to Vercel/Netlify
- [ ] Set up production PostgreSQL
- [ ] Run `prisma migrate deploy` for production schema `[R2]`
- [ ] Configure production Stripe webhook endpoint
- [ ] Configure production CORS origin to match deployed frontend URL `[R2]`
- [ ] Smoke test all features on production
- [ ] README with setup instructions

**Gate criteria:**
- App accessible at public URL
- All features work in production (scan, auth, payments)
- No secrets exposed in repo
- HTTPS enabled
- `GET /api/health` returns `{ status: "ok", db: "connected" }` on production `[R2]`
- Error handling works (no stack traces shown to users)
- **Stripe webhooks verified working on production endpoint** `[R2]`
- **CORS only allows production frontend origin** `[R2]`

---

## 10. Dependencies

### Server
| Package | Purpose |
|---------|---------|
| express | Web framework |
| @prisma/client + prisma | ORM + migrations |
| bcrypt | Password hashing |
| jsonwebtoken | JWT auth |
| cors | Cross-origin requests |
| helmet | Security headers |
| express-rate-limit | Rate limiting |
| axios | HTTP client (for URL scraping) |
| cheerio | HTML parsing (for URL scraping) |
| stripe | Stripe SDK |
| dotenv | Environment variables |
| jest | Testing |
| supertest | API testing |
| dompurify + jsdom | `[R2]` Input sanitization |

### Client
| Package | Purpose |
|---------|---------|
| react + react-dom | UI framework |
| react-router-dom | Client-side routing |
| axios | API client |
| tailwindcss | Utility-first CSS |
| @headlessui/react | Accessible UI components |
| react-icons | Icon library |
| vite | Build tool + dev server |

---

## 11. Future Ideas (NOT in current scope)

> These are parked ideas. Do not implement during any current phase.
> Add to this list when new ideas come up mid-build.

- Browser extension (Chrome)
- Mobile app (iOS/Android)
- AI-powered analysis (Claude/OpenAI API tier)
- Community reporting ("flag this listing")
- Email forwarding analysis (forward suspicious email to check@scamshield.com)
- Company database / reputation scores
- Bulk scan API for enterprise
- Dark mode
- Social sharing of scan results
- Slack/Discord bot integration
- Domain age / WHOIS lookup for URL scans
- Cursor-based pagination (replace offset pagination if scale demands it)
- Redis-backed rate limiting (replace in-memory if scaling to multiple instances)
- Monitoring / error tracking (Sentry, Datadog)
- Scan ruleset versioning in metadata
- Beta tester tier (invite-only unlimited access, no Stripe required)
