Okay, this is a detailed spec review request for a job scam detection SaaS. The user wants a critical review, not new features, focusing on specific areas. I need to follow the format strictly: categorize issues as 🔴 CRITICAL, 🟡 IMPORTANT, or 🟢 MINOR, and for each, state the problem, where it applies, and a concise fix.

Hmm, let's go through each requested area. Data model first. The Scan model sets userId null on delete, which orphans scans—that's bad for user history and analytics. Also, scanCount is just an integer without a monthly reset mechanism; that's a data race and logic gap. The metadata JSON field is flexible but could become a headache for querying later.

Security next. The spec says store access tokens in memory—that's vague and impractical for browser use. It should be clarified as memory for the JS runtime (like a variable) to avoid localStorage XSS risks. Webhook signature verification is mentioned but not shown in the payments.service code; it must be explicitly required. OptionalAuth middleware for the anonymous scan endpoint is risky if misconfigured—it could let authenticated users bypass free tier limits. Also, no mention of sanitizing user-input text for XSS in the scan results display.

API design: The anonymous scan endpoint and authenticated pro scan endpoint are separate, but what if a free user needs URL scanning? The spec doesn't handle that edge case. URL scraping failures are unaddressed—the API needs a clear error response. Rate limiting for anonymous scans is per IP, but if multiple users share an IP (like a coffee shop), they'd be blocked unfairly.

Scam engine: The rule set seems solid, but the scoring algorithm's fixed deductions might lead to floor issues. For example, three high-severity flags would hit zero, but the verdict thresholds might misclassify. Also, rules like "poor_formatting" are subjective and could cause false positives. The URL scraping needs a clear timeout to avoid hanging.

Phase gates: They're mostly good, but Phase 0 doesn't verify the database connection—just Prisma setup. That's a risk. Phase 1's gate criteria mention URL scraper tests, but the spec doesn't define error handling for failed scrapes or non-job-site content.

Deployment: The env example includes a JWT_ACCESS_SECRET but the spec says refresh tokens are in httpOnly cookies—that's correct, but the refresh token rotation logic isn't detailed. Also, no mention of database connection pool limits, which is critical for production under load.

I'll structure the response with these points, ensuring each is concise and actionable, following the user's format.

Here is a critical review of your ScamShield specification, focusing on the areas you requested.
🔴 CRITICAL — Must fix before building

    1. Data Model: Orphaned Scans on User Deletion

        Problem: In the Prisma schema, the Scan model has onDelete: SetNull for the userId relation. If a user deletes their account, all their scan history becomes orphaned (userId = null) but remains in the database. This breaks the value proposition for the user (they lose their history) and creates a database cluttered with un-owned data. It also violates data privacy expectations.

        Location: Section 6, Scan model.

        Fix: Change the relation to onDelete: Cascade. When a user is deleted, all their associated scans should be deleted as well. This respects user privacy and keeps the data clean.

    2. Security & Data Model: Unsafe Monthly Scan Reset Logic

        Problem: The User model uses scanCount and scanResetDate to track usage. This approach is prone to race conditions (two concurrent requests could both check the limit and increment, allowing a user to exceed their quota). It also requires a complex cron job or middleware to reset counts, which is easy to get wrong. A more robust, atomic method is needed.

        Location: Section 5.4 (Users Module) and Section 6 (Data Models).

        Fix: Store the scanCount and periodStart as described, but all updates to scanCount must be performed in a database transaction or with an atomic increment operation provided by Prisma (increment). The scanResetDate should be checked and potentially reset within the same atomic operation to prevent race conditions. A simpler alternative is to store a nextBillingDate and scansUsedThisPeriod, resetting both atomically.

    3. Security: JWT Access Token Storage is Vague and Insecure by Default

        Problem: The spec says access tokens are "stored in memory (not localStorage)." This is good advice, but "in memory" is ambiguous in a React context. Developers might interpret this as a module-level variable, which is volatile and doesn't persist across page refreshes. If not implemented carefully (e.g., using a refresh token to get a new access token on load), it leads to a poor user experience where users are logged out on every refresh. The spec lacks the crucial mechanism for rehydrating the auth state.

        Location: Section 5.2 (Auth Module), Token strategy.

        Fix: The spec must explicitly state that the frontend must request a new access token using the refresh token (sent via httpOnly cookie) immediately after the app loads. This is the standard pattern for this setup. The AuthContext should handle this silent refresh on initialization.

    4. Security & API Design: Missing Stripe Webhook Signature Verification

        Problem: The payments.webhook.js file is mentioned, but the spec does not explicitly state that every webhook event must be verified against the STRIPE_WEBHOOK_SECRET before processing. Failing to do this allows an attacker to send fake webhook events to your endpoint, potentially granting themselves Pro access or canceling other users' subscriptions.

        Location: Section 5.3 (Payments Module), Section 7 (API Endpoints).

        Fix: Add a mandatory step in the webhook handler description: "Verify the Stripe signature using the stripe.webhooks.constructEvent() method and the STRIPE_WEBHOOK_SECRET before reading the event data."

    5. API Design: Unclear Handling of Free Tier Limits on Authenticated Scans

        Problem: The spec defines a /api/scan (public) and /api/scan/pro (protected) endpoint. What happens when a free authenticated user hits their 5-scan monthly limit? The spec doesn't say if they should be downgraded to the public endpoint's capabilities (text-only, no history) or if the /api/scan/pro endpoint should return a 403 (Payment Required) with a clear message. This logic needs to be defined.

        Location: Section 7 (API Endpoints), Section 5.4 (Users Module).

        Fix: Clarify that the middleware on the protected /api/scan/pro endpoint should check the user's tier and scanCount. If the user is FREE and has reached their limit, the endpoint should return a 403 Forbidden error with a specific code (e.g., ERR_MONTHLY_LIMIT_REACHED) so the frontend can prompt them to upgrade.

    6. Scam Engine: URL Scraping Failure is an Unhandled Edge Case

        Problem: The analyzeUrl method in the scanner service does not define what happens if the URL is unreachable, the page requires JavaScript to render (many modern job boards do), or the content cannot be parsed. The spec promises URL analysis for Pro users, but if it fails silently or with a server error, it's a poor experience.

        Location: Section 5.1 (Scanner Module).

        Fix: The analyzeUrl function must have robust error handling. If scraping fails (e.g., timeout, 404, JS-rendered content), it should either return a specific error to the user ("Could not read content from this URL, please paste the text instead") or attempt a fallback method (like using a headless browser service, which adds complexity). This error path must be part of the API response structure.

🟡 IMPORTANT — Should fix

    7. Data Model: Missing Indexes for Performance

        Problem: As the user base grows, queries on Scan by userId and createdAt (for history) will become slow. The User table queries by email and stripeCustomerId also need to be fast. The Prisma schema does not define any indexes.

        Location: Section 6 (Data Models).

        Fix: Add explicit indexes to the Prisma schema.
        prisma

        model User {
          // ...
          email              String @unique // Implicit index
          stripeCustomerId   String? @unique
          // ...
          @@index([email])
        }

        model Scan {
          // ...
          userId        String?
          createdAt     DateTime

          @@index([userId])
          @@index([createdAt])
          @@index([userId, createdAt]) // For paginated history queries
        }

    8. Security: Missing Input Sanitization for Scanner

        Problem: The scanner module accepts arbitrary text and URLs. While the core engine looks for scam patterns, there is no mention of sanitizing this input before storing it in the database or displaying it back in the UI (e.g., in the scan history). A malicious user could inject harmful scripts into the inputText or evidence fields that would then be rendered in another user's dashboard.

        Location: Section 5.1 (Scanner Module), Section 6 (Scan Model).

        Fix: On the backend, sanitize text input upon receipt to remove or escape any potentially malicious HTML/JavaScript before storing it in the inputText or flags[].evidence JSON fields. On the frontend, treat all data from the API as untrusted and use safe rendering methods (e.g., textContent instead of innerHTML in React, which is the default).

    9. API Design: Public Scan Rate Limiting by IP is Problematic

        Problem: The spec uses IP-based rate limiting for anonymous scans (3/day). This is a good start, but it's easily bypassed by VPNs or users on shared networks (universities, offices). It also doesn't differentiate between a single user on a VPN and a bad actor.

        Location: Section 7 (API Endpoints), Rate Limits.

        Fix: While IP-based limiting is a necessary first line of defense, combine it with other heuristics if abuse becomes a problem (e.g., requiring a CAPTCHA after the first anonymous scan). The spec should at least acknowledge this limitation.

    10. Scam Engine: Scoring Algorithm is Too Linear

        Problem: The current scoring algorithm (100 - sum(flag values)) is simple but can lead to misleading results. For example, one "high" severity flag (-20) and two "low" flags (-10 total) results in a score of 70 ("suspicious"), which might underrepresent a clear, high-confidence scam. Conversely, a job with five "low" flags (e.g., poor formatting) would also be "suspicious" (75), which might be an over-penalty for a poorly written but legitimate posting.

        Location: Section 5.1 (Scanner Module), Scoring algorithm.

        Fix: Consider a non-linear or weighted model. For instance, a single "high" flag could automatically push the verdict to "likely_scam" or "scam" regardless of other factors. The rule set should also have a mechanism to prevent a single rule from being triggered multiple times on the same piece of evidence.

    11. Deployment: Missing Database Migration Strategy

        Problem: The deployment plan mentions "Set up production PostgreSQL" but doesn't specify how database schema changes (migrations) will be applied during deployment. Applying them manually or as part of the application start-up is risky and can lead to downtime or inconsistencies.

        Location: Section 9 (Implementation Phases), Phase 6.

        Fix: The deployment process must include a step to run database migrations automatically (e.g., npx prisma migrate deploy) before the new application code starts. This should be part of the CI/CD pipeline or the platform's build/deploy commands.

🟢 MINOR — Nice to address but won't break anything

    12. Phase Gates: Phase 0 Gate Criteria Misses Database Connection

        Problem: Phase 0's gate criteria says "Prisma connects to PostgreSQL successfully," but it's not verifiable by simply starting the server. A health check endpoint that attempts a simple database query (e.g., SELECT 1) would prove the connection is working in the development environment.

        Location: Section 9, Phase 0 Gate criteria.

        Fix: Add to the gate criteria: "A GET /api/health endpoint returns { status: "ok", db: "connected" } after successfully querying the database."

    13. Data Model: Scan Metadata Should Store Version

        Problem: The metadata JSON field in the Scan model is a good idea, but it doesn't include the version of the ruleset used for the analysis. When you update your scam rules in the future, old scan results in the history will be based on a different set of rules, which could be confusing for users.

        Location: Section 6 (Scan Model).

        Fix: Add a rulesVersion field (e.g., a string or integer) to the metadata object so you know which rule set generated that particular result.

This response is AI-generated, for reference only.
