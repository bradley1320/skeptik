# Scanner regression corpora

The scripts here are tracked. The CSVs they read are **not** — they are third-party datasets
totalling roughly 75 MB, and `fake_job_postings.csv` alone exceeds GitHub's 50 MB warning
threshold. `.gitignore` excludes `datasets/*.csv`.

## Scripts

| Script | Corpus | What it reports |
| --- | --- | --- |
| `run-emscad-regression.js` | `fake_job_postings.csv` | Detection rate, false positive rate, legit-rated-as-scam, inconclusive counts |
| `run-modern-scams.js` | `modern-scams-2025.json` (tracked) | Per-category detection across 30 hand-written 2025-era scams |
| `check-new-fps.js`, `check-msg-fps.js` | `fake_job_postings.csv` | Ad-hoc false-positive drilldowns for specific rules |

Run both of the first two after **any** change to `scanner.rules.js`, `scanner.heuristics.js`
or `scanner.service.js`. They pull in opposite directions — tightening a rule to remove false
positives usually costs detection, and the point is to see both numbers move.

## Obtaining the data

`fake_job_postings.csv` is the EMSCAD (Employment Scam Aegean Dataset) release, ~17,880 postings
with a `fraudulent` label, widely mirrored on Kaggle as "Real / Fake Job Posting Prediction".
Drop it in this directory under that filename.

`job_train.csv` and `Fake Postings.csv` are additional mirrors kept for spot checks. Note that
one Kaggle set circulating as "10K fake postings" is AI-generated and useless for evaluation —
it inflates detection because the generator reused obvious scam phrasing.

## Current measured baseline

As of the employer-pays and third-party-account guards (December 2026):

```
Scam detection rate:        13.2% (112/850)
False positive rate:         1.5% (252/16,896)
Legit rated as SCAM (0-39):  0
Legit correctly safe (80+): 98.5%
Inconclusive (not judged):   118 legit, 16 scam
Modern 2025 scams:          24/30 (80.0%)
```

Detection is low because roughly 80% of the corpus scams are impersonated or copied legitimate
postings with no textual anomaly. That is a limit of pattern matching, not a tuning failure —
treat the false positive rate and the legit-as-scam count as the numbers to protect.
