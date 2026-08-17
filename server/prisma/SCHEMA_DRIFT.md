# Known schema drift

The production database contains objects that `schema.prisma` no longer declares.

## What drifted

Commit `1bb9fb1` ("strip to free text-only launch build") removed the payments feature from the
schema without generating a migration. The migrations directory still ends at
`20260221163329_add_trusted_devices`, so the live database retains:

| Object | Kind |
| --- | --- |
| `Subscription` | table |
| `ProcessedEvent` | table |
| `User.tier` | column (`NOT NULL DEFAULT 'FREE'`) |
| `User.stripeCustomerId` | column |
| `User.proExpiresAt` | column |
| `Tier` | enum |
| `SubscriptionStatus` | enum |

## Why this is currently harmless

`prisma migrate deploy` only executes the SQL files in `migrations/`. It never diffs
`schema.prisma` against the database, so it does not detect or act on drift. Prisma Client is
generated from the schema, so it simply never selects the removed columns. Existing rows keep
their values, and new users still get a `tier` because the column has a database-level default.

Account deletion also still works: `Subscription_userId_fkey` is `ON DELETE CASCADE` at the
database level, so Postgres cleans up rows Prisma no longer knows about.

## Why it is not harmless forever

`prisma migrate dev` **does** diff the schema. Run against a drifted database it will detect
these seven objects and offer to reset — which drops everything. That is why the script in
`package.json` is named `db:migrate:dev-only-never-against-production` rather than sitting one
line above `db:deploy` as `db:migrate`.

## How to resolve it

Do this deliberately, not as part of unrelated work, and **only after database backups are
enabled** (Railway Postgres → Backups, available on the Pro plan). There are currently none, and
the volume is the only copy of the data.

1. Enable backups and take one.
2. Export anything still wanted from the doomed tables — the `Subscription` rows are the only
   surviving record of who ever paid:
   ```sql
   SELECT u.id, u.email, u."stripeCustomerId", u.tier, u."proExpiresAt",
          s."stripeSubscriptionId", s.status, s."currentPeriodEnd"
   FROM "User" u LEFT JOIN "Subscription" s ON s."userId" = u.id;
   ```
3. Generate the drop migration locally against a scratch database, review the SQL by hand, and
   apply it with `migrate deploy`.

Until then, leaving the orphan objects in place is the safer option.
