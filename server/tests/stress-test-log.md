# Skeptik Stress Test Log

## Run 1 — 2026-02-20 (Baseline, 30 listings)

**Dataset:** Kaggle "Real or Fake Job Posting" (30 listings: 15 legit, 15 scam)

| Metric | Claude Rating | Skeptik |
|--------|--------------|---------|
| Scams caught (of 15) | 10 (67%) | 6 (40%) |
| Scams missed (rated safe) | 2 | 9 |
| False positives on legit | 2 | 5 |

---

## Full Dataset Runs — 17,855 listings (854 scam, 17,001 legit)

### Progression

| Metric | Run 2 (Baseline) | Run 3 | Run 4 | Run 5 | Run 6 | Run 7 | Run 8 |
|--------|-----------------|-------|-------|-------|-------|-------|-------|
| Scam detection rate | 28.5% (243) | 20.3% (173) | 16.0% (137) | 15.8% (135) | 16.7% (143) | 13.9% (120) | **13.2% (112)** |
| False positive rate | 12.7% (2,162) | 7.2% (1,228) | 3.3% (554) | 3.0% (517) | 3.1% (519) | 3.3% (565) | **1.6% (266)** |
| Legit rated as SCAM (0-39) | 442 | 46 | 46 | 9 | 9 | 6 | **0** |
| Legit correctly safe (80+) | 87.3% | — | 96.7% | 97.0% | 96.9% | 96.7% | **98.4%** |
| Avg legit score | 89.9 | — | 94.7 | 94.9 | 94.9 | 93.2 | — |
| Avg scam score | 80.6 | — | 87.7 | 87.9 | 87.5 | 83.8 | — |

Run 8 is the guarded-critical-patterns change: every critical rule now requires the scam *frame*
and not merely the vocabulary. It is the run that took legit-rated-as-scam to zero. Run 8 counts
come from a slightly different corpus split (850 scam / 16,896 legit, with 134 held back as
inconclusive), so its two rate columns are not exactly comparable with the earlier runs — the
direction is what matters. `datasets/README.md` holds the current baseline; this file is the
history of how it got there.

### Changes Made

**Run 2 → Run 3:**
- [x] Fixed `unrealistic_salary` — handle decimal amounts ($1000.00), "earn over $X", "a week/a day", "X to Y" ranges
- [x] Fixed `too_good_to_be_true` — added WFH+HP combo, broadened WFH detection, fixed HP decimal matching
- [x] Fixed `vague_company` — removed overly broad "our team" and "join our team" patterns
- [x] Fixed `urgency_language` — removed "apply today", "immediately", "asap" (too common in legit). Added scam-specific "get started right now", "positions still available", "urgently required"
- [x] Added `aggregator_middleman` rule — catches "connected with companies hiring", middleman patterns
- [x] Tuned `no_company_identifier` — recognizes company names in context (capitalized proper nouns), expanded legal suffixes (GmbH, SA, Pty, PLC, Solutions, Services, Technologies, etc.)
- [x] Broadened `list_of_requirements_absent` — added "ability to", "must have/be", "proficiency", "knowledge of", "familiar with", "strong skills", "minimum X"

**Run 3 → Run 4:**
- [x] Fixed `personal_info_request` critical FPs — "credit card" now requires requesting context, "driver's license" only on copy/send requests, removed phone number harvesting (too broad), "social security" only as SSN request (not employment benefit)
- [x] Fixed `wire_transfer` critical FPs — MoneyGram/Western Union only in payment instruction context (not as client names in finance jobs), removed generic "wire transfer" and "money order" matches
- [x] Fixed `upfront_payment` critical FPs — removed "background check fee", "$X fee/deposit/payment" standalone, "purchase/invest" standalone. Kept only clear payment-for-job patterns
- [x] Fixed compound penalty — only applies when 3+ flags AND at least 1 medium+ severity flag (prevents 3 low heuristic flags from pushing legit to suspicious)

**Run 4 → Run 5:**
- [x] Further tightened `personal_info_request` — SSN requires requesting verb context, routing number requires requesting verb
- [x] Further tightened `wire_transfer` — Western Union/MoneyGram now require surrounding payment instruction verbs

**Run 5 → Run 6:**
- [x] Added `mlm_scheme` rule (medium severity) — combo detection with strong signals (be your own boss, financial freedom, passive/residual income, six figures in X) and weak signals (unlimited earning, build your team, leads provided, no cold calling, uncapped commission, set your own hours). Fires on 1+ strong OR 2+ total. Caught 8 additional scams with only 2 new FPs.

**Run 6 → Run 7:**
- [x] Added `money_mule` rule (critical) — catches "receive payments into your personal account" + forward/transfer patterns. Catches payment processor scams and money mule recruitment.
- [x] Added `reshipping_scam` rule (high) — catches "receive packages at your home" + reship/forward patterns, pre-paid shipping labels, inspect + reship combos.
- [x] Expanded `check_deposit_scam` — now catches "send you a check" + purchase equipment, certified check, advance payment via check, return remaining funds patterns.
- [x] Expanded `upfront_payment` — added training/course/certification fees with dollar amounts, "deposit of $X", activation/one-time fees.
- [x] Expanded `messaging_app_redirect` — added Signal app detection, "via WhatsApp/Telegram/Signal" pattern. Fixed FPs: removed "call" from phone patterns (calling recruiters is normal), narrowed "reply with" to "reply yes/interested/now/start" only.
- [x] Fixed `upfront_payment` FP — "Startup Investment Studio" (company name) was matching startup pattern. Narrowed to activation/one-time fee/cost only.
- [x] Fixed `check_deposit_scam` FP — "check, no deposit" in unrelated context was matching. Changed to require verb + check patterns.
- [x] Fixed `upfront_payment` FP — "bring the following skills...$ 800" matching. Narrowed `bring` pattern to require fee/deposit/payment context.

### Modern Scam Test — 30 hand-crafted 2024-2025 scam patterns

**Dataset:** 30 realistic job scam postings based on FTC/Heimdal 2024-2025 documented scam patterns. Categories: task/gamified scams, crypto job scams, equipment purchase scams, reshipping scams, advance fee training, WhatsApp/Telegram redirect, fake check, identity theft, MLM, payment processor/money mule, impersonation, mystery shopper.

| Category | Caught | Total | Avg Score |
|----------|--------|-------|-----------|
| Task/gamified scams | 6 | 6 | 9.2 |
| Equipment purchase scams | 2 | 2 | 0.0 |
| Payment processor/money mule | 2 | 2 | 0.0 |
| Advance fee training | 3 | 3 | 0.0 |
| Fake check scams | 2 | 2 | 25.0 |
| Identity theft jobs | 2 | 2 | 0.0 |
| Mystery shopper scams | 1 | 1 | 0.0 |
| Reshipping scams | 2 | 2 | 30.0 |
| WhatsApp/Telegram redirect | 2 | 3 | 58.3 |
| MLM (modern) | 1 | 2 | 57.5 |
| Crypto job scams | 1 | 3 | 61.7 |
| Impersonation scams | 0 | 2 | 90.0 |
| **TOTAL** | **24** | **30** | **80.0%** |

### Key Findings

1. **~80% of scams in the EMSCAD 2020 dataset are indistinguishable from legit postings** — impersonated/copied content with no keyword red flags. No rule-based system can catch these.
2. **Critical rule false positives were the biggest issue** — `personal_info_request` alone caused 333 legit listings to score 0. Fixing this was the single highest-impact change.
3. **Heuristic stacking is the main remaining FP source** — `list_of_requirements_absent`, `no_location`, `no_job_duties` individually are fine but stack up on sparse legit postings.
4. **The compound penalty was too aggressive** — 3 low flags = 30 point deduction was pushing legit postings to "suspicious". Requiring a medium+ flag to trigger it fixed this.
5. **Trade-off is inherent** — tightening rules to reduce FPs also reduces scam detection. The 97% legit accuracy is more important for user trust than catching the remaining impersonation scams.
6. **Modern scam patterns (2024-2025) are more detectable than 2020 impersonation scams** — task scams, money mule, reshipping, and equipment purchase scams all have strong keyword signals that regex catches effectively.
7. **No good public dataset of recent scam job postings exists** — Kaggle's "10K fake postings" (srisaisuhassanisetty) is AI-generated junk (same template for all 10K). Hand-crafted test cases based on FTC/security research reports are more valuable.

### Remaining Gaps

- **Impersonation scams** — copied real company listings (~680 scams) are undetectable without external verification (company API, domain checks)
- **Crypto wallet requirement** — "must create a wallet on our platform" not flagged (caught only when combined with Telegram/WhatsApp)
- **Borderline MLM** — some MLM postings score 60 (just above "likely_scam" threshold) when they only trigger mlm_scheme + low heuristics
- **Template/placeholder detection** — "[Insert title]" template text not flagged
- ~~**6 legit listings still at score 0**~~ — fixed in Run 8; the guards resolved the application-fee, copy-of-passport and Western-Union-as-company-name cases, and the count is now zero
