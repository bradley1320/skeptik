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

| Metric | Run 2 (Baseline) | Run 3 | Run 4 | Run 5 | Run 6 (Final) |
|--------|-----------------|-------|-------|-------|---------------|
| Scam detection rate | 28.5% (243) | 20.3% (173) | 16.0% (137) | 15.8% (135) | **16.7% (143)** |
| False positive rate | 12.7% (2,162) | 7.2% (1,228) | 3.3% (554) | 3.0% (517) | **3.1% (519)** |
| Legit rated as SCAM (0-39) | 442 | 46 | 46 | 9 | **9** |
| Legit correctly safe (80+) | 87.3% | — | 96.7% | 97.0% | **96.9%** |
| Avg legit score | 89.9 | — | 94.7 | 94.9 | **94.9** |
| Avg scam score | 80.6 | — | 87.7 | 87.9 | **87.5** |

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

### Key Findings

1. **~80% of scams in this dataset are indistinguishable from legit postings** — impersonated/copied content with no keyword red flags. No rule-based system can catch these.
2. **Critical rule false positives were the biggest issue** — `personal_info_request` alone caused 333 legit listings to score 0. Fixing this was the single highest-impact change.
3. **Heuristic stacking is the main remaining FP source** — `list_of_requirements_absent`, `no_location`, `no_job_duties` individually are fine but stack up on sparse legit postings.
4. **The compound penalty was too aggressive** — 3 low flags = 30 point deduction was pushing legit postings to "suspicious". Requiring a medium+ flag to trigger it fixed this.
5. **Trade-off is inherent** — tightening rules to reduce FPs also reduces scam detection. The 97% legit accuracy is more important for user trust than catching the remaining impersonation scams.

### Remaining Gaps

- **Impersonation scams** — copied real company listings (~680 scams) are undetectable without external verification (company API, domain checks)
- ~~MLM/commission scheme detection~~ — DONE (Run 6)
- **Template/placeholder detection** — "[Insert title]" template text not flagged
- **9 legit listings still at score 0** — remaining critical rule edge cases
