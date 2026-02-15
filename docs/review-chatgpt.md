Bradley — here is a strict architectural review of the spec as requested. No feature additions. Only structural risks, gaps, and production blockers.

🔴 CRITICAL — Must Fix Before Building
1. Refresh Token Invalidation Is Not Actually Possible

Where: Auth Module + Data Model

Problem:
You state logout(refreshToken) invalidates refresh tokens, but there is no refresh token storage in the database. With stateless JWTs, you cannot revoke a token unless you:

Store token identifiers (jti) server-side

Maintain a token blacklist

Or rotate + persist refresh tokens

Currently, logout cannot work securely.

Fix:
Add a RefreshToken model (or equivalent) with:

tokenId (jti)

userId

expiresAt

revokedAt

createdAt

And validate refresh tokens against stored records.

2. scanCount + scanResetDate Will Break Tier Enforcement

Where: User model + Rate Limits

Problem:
You rely on:

scanCount
scanResetDate

This fails under:

Multiple concurrent scan requests (race conditions)

Horizontal scaling (multiple server instances)

Failed scans (count increment timing unclear)

Stripe downgrade mid-period

Also, "reset monthly" logic is undefined.

Fix:
Do not rely solely on mutable counters. Either:

Calculate monthly usage from Scan.createdAt with indexed queries
OR

Use transactional increment + atomic DB enforcement

At minimum, define:

When scanCount increments (before or after success?)

How/when reset runs

How to prevent race conditions

3. Anonymous Rate Limiting by IP Is Not Reliable

Where: Rate Limits section

Problem:
IP-based rate limiting fails under:

Shared NAT (college/work networks)

IPv6 rotation

Proxy/VPN usage

Horizontal scaling unless centralized store (Redis)

express-rate-limit default memory store will not work in multi-instance production.

Fix:
Specify centralized rate limiter storage (Redis-backed) OR document single-instance limitation.

4. URL Scraper Is a Major SSRF Risk

Where: scanner.scraper.js

Problem:
You allow arbitrary URLs. Without strict validation, users can:

Target internal services (http://localhost:3001
)

Access cloud metadata endpoints (AWS/GCP)

Hit internal network IP ranges

Trigger port scans

This is a classic SSRF vector.

Fix:
Must:

Block private IP ranges

Block localhost

Enforce http/https only

Resolve DNS and re-check IP

Set timeout + max response size

Disable redirects to private addresses

This is non-optional.

5. Stripe Webhook Signature Verification Not Defined

Where: Payments module

Problem:
Spec says “verified by signature” but does not define:

Raw body parsing (required by Stripe)

Handling replay attacks

Idempotency enforcement

What happens if webhook fails

If webhook fails or processes twice, subscription state may corrupt.

Fix:
Explicitly:

Use raw body middleware for webhook route

Verify with STRIPE_WEBHOOK_SECRET

Store processed event IDs to prevent replay

Wrap updates in transaction

6. Tier + Subscription Can Drift Out of Sync

Where: User.tier + Subscription model

Problem:
You store:

User.tier

Subscription.status

These can diverge. Example:

Subscription past_due but tier still PRO

Webhook missed

Manual DB edit

You now have two sources of truth.

Fix:
Define authoritative source. Either:

Derive tier from Subscription.status
OR

Define explicit synchronization rules + transactional updates

7. No Input Size Limits (DoS Risk)

Where: Scanner text input + URL scraping

Problem:
No limits on:

Text length

URL response size

JSON body size

A user can submit:

50MB text payload

Massive HTML pages

Nested JSON to exhaust memory

Fix:
Define:

Max body size (e.g., 100KB)

Max URL fetch size

Request timeout

Express.json({ limit: "Xkb" })

🟡 IMPORTANT — Will Cause Pain Later
8. Scan Model Allows Invalid State

Where: Scan model

Problem:

inputText String?
inputUrl String?

Nothing enforces:

Exactly one must exist

Correct pairing with InputType

You can persist inconsistent rows.

Fix:
Enforce validation in service layer before persistence.

9. Scoring Algorithm Is Linear and Easily Manipulated

Where: Scanner scoring

Problem:
Flat deductions:

low = -5

medium = -10

high = -20

Issues:

Multiple low flags can outweigh a single high

No cap per rule

No weighting normalization

Salary detection requires market baseline (undefined)

Scoring may become erratic.

Fix:
Define deterministic behavior:

Can same rule fire multiple times?

Is there a cap per category?

How is “unrealistic_salary” calculated?

10. No Handling of Partial Scan Failures

Where: /api/scan + URL analysis

Problem:
What happens when:

URL times out?

Page blocked (403)?

Cheerio fails to parse?

Scraper extracts empty text?

Spec does not define error semantics.

Fix:
Define:

HTTP status codes

Whether scanCount increments on failure

User-visible error shape

11. Account Deletion + Stripe Lifecycle Not Defined

Where: Users module + Payments

Problem:
If user deletes account:

Is Stripe subscription canceled?

Or orphaned?

What happens to scans?

What happens to webhook after deletion?

Current schema will cascade Subscription delete but Stripe will remain active.

Fix:
Define deletion flow order:

Cancel Stripe subscription

Wait for confirmation

Delete local records

12. Missing CORS Configuration Definition

Where: Deployment + Security

Problem:
CORS is listed as dependency but:

Allowed origins not defined

Credentials setting not specified

Cookie + CORS interplay not specified

Since refresh token uses httpOnly cookie, CORS must allow credentials explicitly.

Fix:
Specify:

credentials: true

Exact allowed origins

SameSite policy

13. No Transaction Boundaries for Critical Flows

Where: Payments + Scan increment

Problem:
Operations that must be atomic:

Stripe webhook updates

Tier upgrade + subscription insert

ScanCount increment + scan creation

Spec does not mention Prisma transactions.

Fix:
Define transactional usage in service layer.

🟢 MINOR — Won’t Break, But Weak Spots
14. flags and metadata Stored as JSON

Where: Scan model

Problem:
Hard to:

Query analytics later

Aggregate by rule frequency

Optimize indexes

Not a blocker, but limits reporting flexibility.

15. No Email Normalization Strategy

Where: Auth

Problem:
Email uniqueness depends on case sensitivity + trimming.
Spec does not define normalization before save.

16. No Index on Scan.createdAt

Where: Scan model

Pagination on history will degrade without index.

17. Phase Gates Do Not Validate Edge Cases

Example:

Gate says “rate limiting enforces tier limits”

Does not test concurrency

Does not test refresh token replay

Does not test webhook replay

Gates validate happy paths, not adversarial paths.

Overall Risk Assessment

The architecture is solid for an MVP.

The three most dangerous areas are:

Refresh token invalidation (currently broken)

SSRF via URL scraping (serious vulnerability)

Tier/scan enforcement logic under concurrency

Fix those before writing production code.

If you want, I can next run a focused security-only deep dive on the scraping + auth boundary, since those are your highest-risk surfaces.