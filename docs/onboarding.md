# Onboarding (≈30 minutes)

## Prerequisites

- Node 22 (`nvm use`), pnpm 10 (`corepack enable` or `npm i -g pnpm@10`)
- Docker Desktop (for local Supabase)
- Access: GitHub org team, Vercel team (read), Supabase project (dev), Cloudflare (platform team only)

## First run

```bash
pnpm install
cp .env.example .env.local
pnpm db:start            # prints API URL + publishable/secret keys → paste into .env.local
pnpm db:reset            # applies migrations + seed data
pnpm db:types            # regenerate packages/db/src/database.types.ts from the local schema
pnpm dev                 # web :3000 · portal :3001 · admin :3002
pnpm jobs:dev            # outbox + certificate worker (separate terminal)
```

Generate the app secrets in `.env.local` with `openssl rand -hex 32`.

## Seeded accounts

`supabase/seed.sql` creates staff (super admin, admin, HoD, reviewer, faculty mentor, club lead,
principal), a partner, 30 students and 20 projects across every status. With
`ALLOW_DEV_PASSWORD_LOGIN=true` the portal login page shows a _Dev login_ panel; the shared dev password
is set in `seed.sql`. Or use the OTP flow and read the code from Inbucket at http://127.0.0.1:54324.

## Where things live

- Product docs: `docs/architecture.md`, ADRs in `docs/adr/`
- A new page: `apps/<app>/src/app/...` — copy a sibling, keep the guard (`requirePermission`) first.
- A new table: new migration (`pnpm db:diff <name>` or hand-written) + RLS policy + pgTAP test + `pnpm db:types`.
- A new email: `packages/email/src/templates/<key>.tsx` + register in `registry.ts`.

## Before your first PR

Read `docs/conventions.md`. Run `pnpm lint && pnpm typecheck && pnpm test`. Commits follow
Conventional Commits with a scope (`feat(portal): …`) — commitlint enforces it.
