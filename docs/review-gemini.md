Architectural Audit and Technical Risk Assessment of the ScamShield SaaS Infrastructure

The development of ScamShield, a specialized software-as-a-service application designed to detect fraudulent job postings, requires a rigorous architectural foundation to handle the complexities of web scraping, deterministic risk scoring, and multi-tenant subscription management. This critical review evaluates the project specification to identify structural deficiencies, security gaps, and operational risks that would compromise the platform's stability or security in a production environment. The analysis focuses on the existing tech stack—Next.js 14, Prisma ORM, PostgreSQL, Supabase, and Stripe—and identifies where the proposed implementation falls short of enterprise-grade standards.

The assessment is divided into six critical domains: data modeling, security architecture, API design, scam engine logic, phase gate criteria, and deployment strategy. Each section identifies specific flaws, their locations within the specification, and the necessary remediation steps.
Data Model Integrity and Schema Robustness

The Prisma schema serves as the primary contract for data persistence and relationship management. A review of the proposed models reveals significant gaps in auditability, subscription state management, and the handling of idempotent operations. In a high-stakes SaaS environment, data loss or corruption often stems from a failure to account for chronological lineage and external system synchronization.
Missing Audit Lineage and Temporal Fields

The current specification lacks standardized audit fields across all primary models. Production databases require createdAt and updatedAt fields to maintain data lineage, troubleshoot state changes, and satisfy compliance frameworks such as SOC 2. Without these timestamps, the engineering team cannot reconstruct the sequence of events during a failure, nor can they perform accurate usage analytics over time.  
Model	Missing Field	Risk Level	Architectural Impact
All Models	createdAt, updatedAt	🔴 CRITICAL	

Prevents troubleshooting of state changes and chronological auditing.
User	lastLoginAt, deletedAt	🟡 IMPORTANT	

Necessary for dormant account cleanup and GDPR-compliant soft deletes.
Subscription	stripeSubscriptionId, currentPeriodEnd	🔴 CRITICAL	

Prevents accurate synchronization with Stripe billing cycles and access revocation.
Scan	ipAddress, userAgent	🟡 IMPORTANT	

Essential for forensic analysis of automated abuse and rate limit enforcement.
 
Subscription State and Tier Synchronization

The relationship between the User and Subscription models is currently oversimplified. The specification defines user tiers as a static enum (FREE or PRO), but it fails to account for the complex lifecycle of a Stripe subscription. In production, a subscription is rarely a binary active/inactive state; it transitions through statuses such as trialing, past_due, unpaid, and incomplete_expired.  

If the data model only tracks the tier and not the specific Stripe subscription status, the application will struggle to handle grace periods. For instance, a user in past_due status should ideally retain access for a limited time while being prompted to update their payment method, whereas an unpaid user must be immediately restricted. Furthermore, the lack of a stripeSubscriptionId in the schema means that the application cannot reliably distinguish between a user renewing an old plan and a user starting a new one, leading to potential billing reconciliation errors.  
The Idempotency Gap in Usage Tracking

One of the most dangerous gaps in the data model is the absence of an idempotency mechanism for scan counts. Stripe webhooks, which the system relies on for provisioning, can be delivered multiple times due to network retries. If the scanCount is incremented upon every webhook arrival without checking against a unique stripeEventId or a client-generated idempotency key, the system will erroneously exhaust a user's limits, causing significant support overhead.  

🔴 CRITICAL FLAG — DATA MODEL: Missing Idempotency Support.

    Problem: The schema does not include a ProcessedEvent table or an idempotencyKey field for scans and transactions.

    Location: Data Model — Prisma Schema.

    Fix: Create a ProcessedEvent model to store stripeEventId and unique request keys. Add an idempotencyKey field to the Scan model to ensure that retried API calls do not increment usage counts multiple times.  

JSON Schema Risks for Scoring Indicators

The specification proposes storing flags as a JSON object within the Scan model. While JSONB in PostgreSQL offers flexibility, it creates a "data silo" that is difficult to query for platform-wide analytics. If the business later requires a report on the most common scam indicators across the entire user base, performing this query on a JSONB field will be computationally expensive and slow at scale. Normalizing core flags into a relational structure or a separate ScanFlag table would improve query performance and data integrity.  
Security Architecture and Vulnerability Assessment

The security of a SaaS application built on Next.js 14 and Supabase must be defended against both framework-specific flaws and traditional web vulnerabilities. The current specification leaves several high-severity vectors open to exploitation.
Critical Next.js and React Vulnerabilities

A major risk identified is the reliance on unpatched versions of the Next.js App Router and the React Server Components (RSC) "Flight" protocol. Recent disclosures (CVE-2025-55182 and CVE-2025-66478) have assigned a maximum severity score of 10.0 to these vulnerabilities, which allow unauthenticated Remote Code Execution (RCE).  
Vulnerability	Mechanism	Impact	Mitigation
CVE-2025-55182	Insecure RSC deserialization	Unauthenticated RCE on server	

Patch to React 19.0.1+ or fixed Next.js version.
CVE-2025-66478	RSC Flight protocol flaw	Full server compromise	

Upgrade to Next.js 14.2.25+ or 15.0.5+.
CVE-2025-29927	Authorization bypass	Internal request spoofing	

Block x-middleware-subrequest headers from external sources.
 

🔴 CRITICAL FLAG — SECURITY: Framework RCE Vulnerability.

    Problem: Next.js 14 (pre-patch) and the React 19 ecosystem contain high-fidelity exploits for unauthenticated remote code execution via the RSC protocol.  

    Location: Deployment — Framework Versions.

    Fix: Explicitly specify the use of hardened versions (Next.js 14.2.25+ or 15.5.7+) and verify that the react-server-dom packages are updated to secure releases.  

Row Level Security (RLS) vs. Prisma Conflict

There is a fundamental architectural conflict between the choice of Prisma ORM and the use of Supabase's Row Level Security (RLS). Prisma typically connects to the PostgreSQL instance using a direct database URL with a service role that bypasses RLS entirely.  

In the current spec, if the developers assume RLS is protecting the data while using Prisma, they are mistaken. Any query executed by Prisma will have full read/write access to all rows regardless of the user's JWT context unless ownership checks are manually and redundantly added to every Prisma call (e.g., where: { userId: currentUserId }).  

🔴 CRITICAL FLAG — SECURITY: RLS Bypass via Prisma.

    Problem: Prisma connects with elevated privileges, ignoring Supabase RLS policies and potentially allowing one user to access another's data if application logic is flawed.  

    Location: Security — Authentication/Authorization.

    Fix: Either migrate from Prisma to the Supabase Client (which honors RLS) or implement a strict Data Access Layer (DAL) in the backend that enforces ownership filters on every query. Disabling the public PostgREST API is also recommended if Prisma is the sole accessor.  

Scraper Safety and Server-Side Request Forgery (SSRF)

The Scam Engine accepts a user-provided URL and fetches it using axios and cheerio. This design is a textbook vector for Server-Side Request Forgery (SSRF). An attacker could provide a URL such as http://169.254.169.254/latest/meta-data/ to probe the internal metadata service of the hosting provider (Railway, Render, or AWS) and steal cloud credentials.  

🔴 CRITICAL FLAG — SECURITY: SSRF via URL Scraper.

    Problem: The scraper fetches arbitrary URLs from the server side without egress filtering, risking internal network exposure.  

    Location: Scam Engine — URL Scraping.

    Fix: Implement a strict allow-list for URLs, prohibit internal IP ranges (RFC 1918), and run the scraper in a restricted, sandboxed environment or via a specialized third-party proxy that filters internal traffic.  

Webhook Verification Logic

The specification mentions verifying Stripe webhook signatures but does not detail the implementation. A common failure point in Next.js/Express applications is the failure to use the raw request body for HMAC-SHA256 signature verification. If the request body is parsed as JSON before the verification step, the signature will mismatch, potentially leading developers to disable the check in frustration, which opens the system to spoofed payment events.  
API Design and Operational Edge Cases

The API design provides basic functionality but lacks the robustness required to handle failures in a distributed system.
Handling Limits During Asynchronous Processing

A critical edge case involves users hitting their usage limits while a long-running scan is in progress. The current specification does not define how the system should react if a free user (limited to 5 scans/month) initiates a scan when they have 1 remaining, but the scan fails or times out.  

If the system decrements the count after a successful scan, a race condition allows the user to trigger multiple simultaneous scans before the count updates. If it decrements before, and the scraper fails, the user is penalized for a system error.  

🟡 IMPORTANT FLAG — API DESIGN: Race Condition in Usage Limits.

    Problem: Usage tracking logic is susceptible to concurrent request exploits.  

    Location: API — Protected Endpoints.

    Fix: Use an atomic database transaction to decrement the limit and create a "pending" scan record. Implement a rollback mechanism or a "failed" state so users are not penalized for scraper timeouts.  

Scraper Failure Modes and Error Enums

The specification treats URL scraping as a binary success/failure event. However, in production, scraping fails for diverse reasons: timeouts, 403 Forbidden (bot detection), DNS resolution errors, or empty content.  

If the scraper is blocked by Cloudflare or another WAF, the engine may return a "Safe" verdict because no scam indicators were found in the "Access Denied" page. This is a catastrophic failure of the core product value.  

🟡 IMPORTANT FLAG — API DESIGN: Silent Scraper Failures.

    Problem: The API does not distinguish between a clean job post and a blocked scraper attempt.  

    Location: API — Scam Engine.

    Fix: Introduce a verdict enum value for INCONCLUSIVE or UNABLE_TO_SCAN. The API must return a specific error code when a bot-block is detected so the user knows the results are not valid.  

Pagination Strategy and Scalability

The spec calls for "paginated scan history" but does not define the strategy. Offset pagination (LIMIT 10 OFFSET 100) becomes increasingly slow as the database grows because the engine must scan all previous rows. For a SaaS application where history is a key feature, cursor-based pagination is the industry standard for performance and consistency.  
Scam Engine Integrity and Scoring Rules

The Scam Engine uses a deterministic, rule-based algorithm. While this avoids the "hallucinations" of large language models, the current implementation is mathematically and logically fragile.
Soundness of the Scoring Algorithm

The proposed algorithm starts at a base score of 100 and subtracts points based on flags found :  
Sfinal​=100−∑wi​

Where wi​ represents the weight of each identified flag. The weights are assigned as Low (-5), Medium (-10), and High (-20).

The Problem: This linear subtraction does not account for "Killer Flags"—indicators that are so severe they should immediately result in a SCAM verdict regardless of other content. For example, if a job post explicitly asks for an "upfront payment for equipment," that is a 100% scam indicator. In the current math, a post with an "upfront payment" flag (-20) and no other issues would score an 80, which the spec classifies as "Safe". This is a logic error that would break the product's primary utility.  

🔴 CRITICAL FLAG — SCAM ENGINE: Flawed Scoring Math.

    Problem: Linear point deduction allows high-severity scams to be classified as "Safe" if they only trigger one major flag.  

    Location: Scam Engine — Scoring Algorithm.

    Fix: Implement a "Critical" flag category that overrides the sum and forces the score to < 40. Transition to a weighted average or a Bayesian probability model for more nuanced results.  

Missing Scam Patterns and Technical Signals

The current rule set focuses heavily on linguistic patterns like "urgency" or "poor formatting". Modern job scams utilize more sophisticated technical deception that the current ruleset misses.  
Missing Indicator	Category	Detection Mechanism
Domain Age	High	

Check WHOIS data; domains < 30 days old are highly suspicious.
Email Mismatch	Medium	

Flag if the "apply" email domain doesn't match the company website.
Generic Provider	Low	

Flag use of Gmail/Yahoo for "official" corporate recruiting.
SSL Status	Medium	

Check if the URL is hosted on an unencrypted or self-signed site.
Impersonation	High	

Compare company name against a list of "Verified Employers".
 

🟡 IMPORTANT FLAG — SCAM ENGINE: Missing Technical Risk Indicators.

    Problem: The ruleset is too narrow and misses common technical signals of fraud.  

    Location: Scam Engine — Rule Set.

    Fix: Integrate metadata checks (domain age, SSL certificate, email domain validation) into the scoring logic.  

Scraper Reliability and Timeouts

The use of cheerio and axios in a serverless environment (Next.js API routes) poses a timeout risk. Scraping a website often takes 5–15 seconds, but standard serverless functions may have execution limits or start to incur high costs. If the target site is slow, the API will timeout, leaving the database in an inconsistent state.  

🟡 IMPORTANT FLAG — SCAM ENGINE: Scraper Performance Bottleneck.

    Problem: Synchronous scraping in the request-response cycle leads to frequent timeouts.  

    Location: Scam Engine — URL Scraping.

    Fix: Move the scraping and analysis logic to an asynchronous background worker (e.g., a dedicated microservice or a job queue). Use a status-polling or webhook approach to inform the frontend when the analysis is complete.  

Phase Gates and Implementation Logic

The phased implementation plan is logical in its sequence but contains critical ordering issues and lacks realistic "done" criteria for the gates.
Ordering Issues: Security as an Afterthought

The specification places the "Security Audit" in Phase 6, after the core engine and Stripe integration are already built. In a security-centric product, this is fundamentally flawed. Building the database and API (Phases 1-2) without SSRF protection or proper RLS configuration will lead to massive rework when the Phase 6 audit inevitably finds deep-seated architectural holes.  

🟡 IMPORTANT FLAG — PHASE GATES: Security Audit Delayed.

    Problem: Critical security measures are treated as a final polish rather than a foundational requirement.  

    Location: Phase Gates — Phase 6.

    Fix: Move the "Security Architecture Review" to Phase 1. Implement automated vulnerability scanning (e.g., Snyk or npm audit) and SSRF filtering as part of the Phase 2 gate criteria.  

Gate Criteria Gaps

Passing a gate should prove that the phase's objectives are met. The current gates are largely based on "feature completion" rather than "operational readiness". For example, the Phase 5 gate (Stripe) should not just require "successful payments" but also "successful handling of failed payments, disputes, and duplicate webhooks".  
Deployment and Production Reliability

The deployment strategy for ScamShield lacks the observability and resilience measures required for a public-facing SaaS platform.
Missing Observability and Monitoring

The specification mentions deployment to Railway/Vercel but lacks a strategy for monitoring and error tracking. In production, a "silent failure" in the scam engine (e.g., the scraper getting blocked) is worse than an outright crash. Without integrated monitoring (e.g., Datadog, New Relic, or Sentry), the team will only learn about failures through customer complaints.  
Monitoring Layer	Component	Tooling Requirement
Application	Scraper Failure Rates	

Custom metrics for 403/404/Timeout errors.
Database	Connection Pool Health	

Prisma/Supabase monitoring to prevent exhaustion.
Infrastructure	API Latency	

Tracking "Time to Verdict" for scans.
Billing	Webhook Delivery	

Stripe Dashboard alert for failed delivery.
 

🟡 IMPORTANT FLAG — DEPLOYMENT: Lack of Monitoring Strategy.

    Problem: No provision for real-time error tracking or scraper performance monitoring.  

    Location: Deployment — Phase 6.

    Fix: Integrate a centralized logging and observability platform. Implement "Health Check" endpoints that verify database and scraper connectivity.  

Rate Limiting and DDoS Protection

The spec mentions IP-based rate limiting for anonymous users but does not specify the algorithm or the storage layer. If rate limits are stored in local memory, they will reset every time the serverless function restarts or the container redeploys. Furthermore, a simple IP-based limit is easily bypassed by proxy rotation or botnets.  

🟡 IMPORTANT FLAG — DEPLOYMENT: Ineffective Rate Limiting.

    Problem: IP-based memory-stored limits are unreliable in distributed serverless environments.  

    Location: Security — API Security.

    Fix: Implement rate limiting using a distributed store like Redis (available on Railway). Use a "Token Bucket" or "Sliding Window" algorithm and consider device fingerprinting to prevent multi-account/multi-IP abuse.  

Compliance and Audit Trails

For a tool used in the fraud detection space, maintaining a tamper-proof audit trail of scans is critical for legal and trust reasons. The current spec does not address data retention policies or the immutability of scan logs. If a user later disputes a verdict, the system needs to have preserved the raw data that led to that score.  
Summary of Senior Architect's Review

The ScamShield project is technically viable but currently suffers from architectural "blind spots" that would lead to production failure. The most severe issues involve the scoring algorithm's inability to handle catastrophic flags, the security risks inherent in the Next.js/React ecosystem, and the fundamental mismatch between Prisma and Supabase RLS.
Consolidating the Technical Debt
Priority	Category	Problem	Rationale
🔴	Security	RSC Flight RCE (CVE-2025-66478)	

Allows full unauthenticated server compromise.
🔴	Security	SSRF in Scraper	

Can lead to cloud credential theft and internal network probing.
🔴	Logic	Scoring Algorithm	

Allows major scams to be marked "Safe" via linear math.
🔴	Data	Webhook Idempotency	

Will result in inaccurate billing and usage exhaustion.
🟡	Security	RLS/Prisma Mismatch	

Creates a risk of cross-user data leakage.
🟡	API	Scraper Block Handling	

Leads to "Safe" verdicts on blocked/failed scrapes.
🟡	Operations	Monitoring/Logging	

Blindness to production scraper failures.
 

The remediation of these issues requires a shift in focus from "feature-building" to "resilient systems engineering." By adopting hardened framework versions, implementing a robust background processing model for scraping, and refining the scoring math to prioritize high-severity indicators, the ScamShield platform can achieve the reliability and security necessary for its mission. Failure to address the 🔴 CRITICAL flags prior to construction will likely result in a product that is both insecure and ineffective at its primary task of fraud detection.
payproglobal.com
What is SaaS Compliance Audit Trail? Key Role and Logs - PayPro Global
Opens in a new window
noltic.com
SaaS Security Best Practices with Salesforce - Noltic
Opens in a new window
datasunrise.com
Data Audit Trails: Best Practices for Security & Compliance - DataSunrise
Opens in a new window
amlwatcher.com
How Fraud Detection Rules Keep Institutions Ahead of Evolving Financial Crime?
Opens in a new window
integrate.io
How to Build Data Pipelines for the SaaS Industry - 2026 | Integrate.io
Opens in a new window
docs.stripe.com
How subscriptions work - Stripe Documentation
Opens in a new window
docs.stripe.com
Using webhooks with subscriptions | Stripe Documentation
Opens in a new window
zuplo.com
10 Best Practices for API Rate Limiting in 2025 | Zuplo Learning Center
Opens in a new window
stytch.com
Top techniques for effective API rate limiting - Stytch
Opens in a new window
flycode.com
Stripe Guide: manage Stripe billing lifecycle and reporting - FlyCode
Opens in a new window
magicbell.com
Stripe Webhooks: Complete Guide with Event Examples - MagicBell
Opens in a new window
docs.stripe.com
Go-live checklist - Stripe Documentation
Opens in a new window
medium.com
Handling Payment Webhooks Reliably (Idempotency, Retries, Validation) - Medium
Opens in a new window
docs.stripe.com
Idempotent requests | Stripe API Reference
Opens in a new window
stripe.com
Designing robust and predictable APIs with idempotency - Stripe
Opens in a new window
security.berkeley.edu
Critical Vulnerabilities in React and Next.js | Information Security Office - UC Berkeley
Opens in a new window
nextjs.org
Security Advisory: CVE-2025-66478 - Next.js
Opens in a new window
unit42.paloaltonetworks.com
Exploitation of Critical Vulnerability in React Server Components (Updated December 12)
Opens in a new window
cybersecuritydive.com
Critical vulnerabilities found in React and Next.js - Cybersecurity Dive
Opens in a new window
ncsc.gov.uk
Vulnerability affecting Next.js web development framework - NCSC.GOV.UK
Opens in a new window
dev.to
Using Prisma with Next.js and Supabase — What Actually Works (and What Doesn't)
Opens in a new window
reddit.com
Security concerns with NextJs, Supabase + Prisma - Reddit
Opens in a new window
reddit.com
Using Prisma with Supabase: Avoiding Breaks with RLS and Table Changes? - Reddit
Opens in a new window
zenstack.dev
Supabase RLS Alternative - ZenStack
Opens in a new window
nextjs.org
Guides: Authentication - Next.js
Opens in a new window
webscraper.io
Headless Scraping with Cheerio - Web Scraper
Opens in a new window
blog.apify.com
Serverless web scraping with TypeScript and AWS Lambda - Apify Blog
Opens in a new window
medium.com
Mastering Stripe Webhook Integration in ASP.NET Core: A Practical Guide with Production-Ready Patterns | by Aaryan Jha | Medium
Opens in a new window
medium.com
Rate Limiting APIs: Best Practices for Protecting Your Backend | by Mohit Mallick - Medium
Opens in a new window
stackoverflow.com
Axios get request working locally but timing out on serverless - Stack Overflow
Opens in a new window
stackoverflow.com
Cheerio not loading HTML inside Axios get request - all of which is inside an aysnchronous intent handler
Opens in a new window
seon.io
Fraud Scoring: What Is It & How Does It Work - SEON
Opens in a new window
flagright.com
Best Dynamic Risk Scoring for AML: Averages vs. Weighted - Flagright
Opens in a new window
frontlinesourcegroup.com
Job Scam Detection: Spot Fraud Signs, Verify Offers & Avoid Employment Scams in 2026 - Frontline Source Group
Opens in a new window
pmc.ncbi.nlm.nih.gov
The analysis of fraud detection in financial market under machine learning - PMC
Opens in a new window
jobswift.ai
How AI Detects Job Scams in Real Time
Opens in a new window
sardine.ai
Job application fraud detection for modern hiring teams - Sardine
Opens in a new window
nisos.com
Employment Fraud Indicators: What You Need to Know - Nisos
Opens in a new window
docs.stripe.com
Handle verification outcomes - Stripe Documentation
Opens in a new window
secureleap.tech
SOC 2 Compliance Checklist: 8 Essential Steps for B2B SaaS in 2026 - SecureLeap
Opens in a new window
controlup.com
Top SaaS Monitoring Tools for 2026 - ControlUp
Opens in a new window
capturethebug.xyz
7 SaaS Security and Monitoring Tools of 2026 Chosen by CISOs | Capture The Bug
Opens in a new window
supabase.com
Troubleshooting | RLS Performance and Best Practices - Supabase Docs
Opens in a new window
blog.incidenthub.cloud
How to Monitor SaaS Status in 2026 : A Complete Guide - The IncidentHub Blog
Opens in a new window
