# Hastelicious

Initial Phase 1 foundation for Hastelicious.

## Stack
- Cloudflare Workers — HTTP/API application runtime.
- Cloudflare D1 — persistent relational data.
- Cloudflare Durable Objects — real-time community chat coordination and ephemeral message storage.
- R2 — intentionally disabled; no bucket or binding is configured.

## Project documents
- `instructions.md` — permanent implementation rules.
- `roadmap.md` — six-phase plan and approval gates.
- `progress.md` — verified project status.
- `suggestions.md` — proposals that require explicit approval.
- `devlog.md` — chronological change log.

## Setup
1. Install a current Node.js LTS release.
2. Run `npm install`.
3. Create a D1 database using the name `hastelicious-db`.
4. Copy the returned database ID into `wrangler.jsonc`, replacing `REPLACE_WITH_D1_DATABASE_ID`.
5. Run `npm run db:migrate:local` to apply the schema to the local D1 emulator.
6. Run `npm run dev` for local Worker development.

Remote database creation, remote migrations, and deployment are intentionally not run by this starter package.

## Commands
- `npm run dev` — local Worker development.
- `npm run typecheck` — TypeScript check.
- `npm run db:migrate:local` — apply local D1 migrations.
- `npm run db:migrate:remote` — apply remote migrations (only after database ID is configured and user approves).
- `npm run deploy` — deploy (only after explicit user approval).

## Phase boundary
This is a foundation scaffold, not a finished social platform. Authentication, social APIs, visual UI, chat behavior, moderation detection, and report handling are not implemented yet. Follow `roadmap.md` in order.
