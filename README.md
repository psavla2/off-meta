# Off-Meta

Rare-answer trivia for League of Legends. Score higher for answers nobody else thinks of.

## Local Setup

### Prerequisites
- Node.js 18+
- A [Neon](https://neon.tech) Postgres database
- An [Upstash](https://upstash.com) Redis instance

### Install & Run

```bash
npm install
cp .env.example .env.local   # fill in your credentials
npx drizzle-kit push          # apply schema to your database
npm run dev                   # http://localhost:3000
```

### Environment Variables

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Neon Postgres connection string |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token |
| `COOKIE_SECRET` | Random 32+ char string for signing device cookies |
| `RUN_TOKEN_SECRET` | Random 32+ char string for signing run JWTs |
| `DAILY_SALT` | Salt for daily prompt selection PRNG |
| `ADMIN_PASSWORD` | Password for the admin dashboard at `/admin` |

## Scripts

```bash
npx tsx scripts/validate-pack.ts packs/league   # Validate pack structure
npx tsx scripts/sync-ddragon.ts packs/league     # Sync champion list from Riot
npx tsx scripts/flush-redis-to-db.ts             # Flush Redis pick buffers to Postgres
npx vitest run                                    # Run unit tests
```

## Adding a New Pack

1. Create `packs/<pack-id>/pack.json` with theme config (see `packs/league/pack.json`)
2. Create `packs/<pack-id>/prompts.json` with prompts and answers
3. Create `packs/<pack-id>/entities.json` with all entity names for autocomplete
4. Run `npx tsx scripts/validate-pack.ts packs/<pack-id>` to validate
5. No code changes needed — the pack system is fully data-driven

## Deploy

Deploy to Vercel:

```bash
npm install -g vercel
vercel --prod
```

Set all environment variables in the Vercel dashboard. Add a Vercel Cron to run `flush-redis-to-db.ts` every 60 seconds.

## Architecture

- **Next.js App Router** — static home/play pages, dynamic API routes
- **Neon Postgres** — players, runs, pick counts, streaks, guess logs
- **Upstash Redis** — hot pick-count buffering, rate limiting, run token TTLs
- **Drizzle ORM** — type-safe schema and queries
- Answer validation happens server-side only — no answer data is ever sent to the client

## Legal

Fan-made, not affiliated with or endorsed by Riot Games. Champion names and game facts used as text only. No Riot logos, splash art, or map art.
