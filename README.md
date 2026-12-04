# BuildX

Products built by SVCE students — the showcase, student portal and operations console for
**BuildX**, run by GDG on Campus SVCE and backed by CSM, SVCE.

|                | URL                                                                           | Code                                              |
| -------------- | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| Public site    | https://buildxsvce.me                                                         | `apps/web`                                        |
| Student portal | https://app.buildxsvce.me                                                     | `apps/portal`                                     |
| Admin console  | https://admin.buildxsvce.me                                                   | `apps/admin`                                      |
| Media CDN      | https://cdn.buildxsvce.me                                                     | Cloudflare R2                                     |
| Email          | send: `mail.buildxsvce.me` (Resend) · receive: `*@buildxsvce.me` (Cloudflare) | `packages/email`, `services/email-inbound-worker` |

**Stack:** Next.js 16 · React 19 · Tailwind CSS v4 · Supabase (Postgres, Auth, RLS, Realtime, pgmq,
pg_cron) · Cloudflare (Email Routing, Workers, R2, Turnstile) · Resend · Vercel · pnpm + Turborepo.

## Quick start

```bash
pnpm install
cp .env.example .env.local      # fill in keys printed by the next command
pnpm db:start && pnpm db:reset  # local Supabase + migrations + seed
pnpm dev                        # web :3000 · portal :3001 · admin :3002
pnpm jobs:dev                   # email outbox + certificate worker
```

Full guide: [docs/onboarding.md](docs/onboarding.md). Free-tier production deploy: [docs/deployment.md](docs/deployment.md).

## Repository layout

```
apps/
  web/        public showcase (Cache Components, static CSP)
  portal/     student portal (OTP + Google hd, onboarding, projects, invites, notifications, certificates)
  admin/      staff console (dashboard, students, approvals, certificates, shared inbox, webhooks, 20+ module stubs)
packages/
  config/ ui/ utils/ validators/ db/ auth/ email/ storage/ notifications/ certificates/ analytics/
services/
  email-inbound-worker/   Cloudflare Email Worker → R2 + signed webhook
  jobs/                   outbox drainer + certificate renderer (runs in admin /api/cron/jobs in prod)
supabase/
  migrations/  seed.sql  tests/ (pgTAP)  config.toml
docs/
  architecture.md  adr/  onboarding.md  conventions.md  email-setup.md  runbooks/
e2e/           Playwright (web, portal, admin projects)
```

## Scripts

| Command                                                                  | What it does                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------ |
| `pnpm dev` / `build` / `lint` / `typecheck` / `test`                     | Turborepo across all workspaces                        |
| `pnpm e2e`                                                               | Playwright (starts all three apps)                     |
| `pnpm db:start` · `db:reset` · `db:test` · `db:types` · `db:diff <name>` | Local Supabase lifecycle, pgTAP tests, type generation |
| `pnpm email:dev`                                                         | React Email preview on :3005                           |
| `pnpm jobs:dev`                                                          | Background worker with hot reload                      |

## Docs

- [Architecture](docs/architecture.md) (system diagram, security model, reliability patterns)
- [ADRs](docs/adr) · [Conventions](docs/conventions.md) · [Email + DNS setup](docs/email-setup.md) · [Runbooks](docs/runbooks)

Open work is tagged in code as `TODO(web|portal|admin|platform)`: `grep -rn "TODO(" apps packages services`.
