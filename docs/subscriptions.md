# Skeptik — Subscriptions & Services

## Current Monthly Cost: ~$5/mo + domain renewal

| Service | What it does | Plan | Cost | Scale trigger |
|---|---|---|---|---|
| **Railway** | Server + Postgres | Hobby ($5/mo) | $5/mo | Watch if DB exceeds 1GB or compute spikes |
| **Vercel** | Frontend hosting | Free | $0 | Free = 100GB bandwidth/mo. Pro is $20/mo |
| **Squarespace** | Domain (skeptik.app) | Domain only | ~$12-20/yr | Just annual renewal |
| **Stripe** | Payment processing | Pay-as-you-go | 2.9% + 30c/txn | No monthly fee, scales with revenue |
| **Resend** | Verification/reset emails | Free | $0 | Free = 3,000 emails/mo, 100/day. Pro $20/mo |
| **Sentry** | Error tracking | Free (Developer) | $0 | Free = 5,000 errors/mo. Team $26/mo |
| **GitHub** | Code repo + CI/CD | Free | $0 | Free Actions minutes are plenty |
| **Google OAuth** | Social login | Free | $0 | Always free |

## Scaling Milestones

- **~100 users**: All free tiers hold
- **~1,000 users**: Watch Resend daily email limit (100/day on free)
- **~5,000+ users**: Likely need Vercel Pro ($20), Resend Pro ($20), Railway usage bump

## Paid Plan Upgrade Features

### Vercel Pro — $20/mo
- Preview deployments with comments (great for getting feedback)
- Password-protected preview URLs
- 1TB bandwidth (10x free)
- Serverless function duration: 60s (vs 10s free) — not relevant for you since backend is Railway
- Web analytics built-in (no extra tracking script needed)
- **Worth it when**: You're getting real traffic and want analytics without adding Google Analytics

### Resend Pro — $20/mo
- 50,000 emails/mo (vs 3,000 free)
- No daily send limit (vs 100/day free)
- Custom tracking domain (emails come from your domain, better deliverability)
- Dedicated IPs available
- Webhook notifications for bounces/complaints
- **Worth it when**: You have 100+ users signing up per day, or deliverability becomes an issue

### Sentry Team — $26/mo
- 50,000 errors/mo
- Performance monitoring (track slow API endpoints)
- Session replay (watch real user sessions to debug issues)
- Alerts via Slack/email/PagerDuty
- Release tracking (see which deploy introduced a bug)
- **Worth it when**: You want performance monitoring or session replays to debug UX issues

### Railway Pro — $20/mo
- Multi-region deployments
- More compute/memory included
- Priority support
- **Worth it when**: You need better uptime/performance or are in multiple regions

### Stripe (no tiers, but useful add-ons)
- Stripe Tax ($0.50/txn) — auto-calculates sales tax
- Stripe Billing Portal — lets customers self-manage subscriptions (you already use this)
- Radar (fraud protection) — included free on standard pricing
- **Worth it when**: You're doing enough volume to worry about tax compliance

### GitHub Pro — $4/mo (or free for students/OSS)
- 3,000 CI/CD minutes (vs 2,000 free)
- Required reviewers on PRs
- Code owners
- **Worth it when**: Probably never for a solo dev. Free tier is plenty.
