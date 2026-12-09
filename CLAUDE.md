# Pocket: notes for coding agents

Personal budget app. Monorepo: `apps/web` (Next.js 16, also the API), `apps/mobile` (Expo SDK 58, Android), `packages/shared` (zod schemas, types, money helpers), `packages/db` (Drizzle + Postgres). See README.md.

- Read `apps/web/AGENTS.md` before touching Next.js code and `apps/mobile/AGENTS.md` before touching Expo code: both frameworks are newer than most training data.
- Money is integer cents everywhere (`@pocket/shared` money helpers). No floats for amounts.
- API contracts live in `packages/shared` as zod schemas; web route handlers and the mobile client both use them.
- Schema change → edit `packages/db/src/schema.ts`, run `pnpm db:generate`, commit the SQL in `packages/db/drizzle/`. Never edit an applied migration.
- Add Expo packages with `npx expo install <pkg>` from `apps/mobile`, not `pnpm add`.
- CI runs locally only: `pnpm verify` (add `--docker` before a deploy). No GitHub Actions workflows.
- Never commit `.env*` files except `*.example`.
- **Each phase runs in its own session, from kick-off to ship, never in the session the owner talks to.** That session first reads the roadmap and the earlier phases' outcomes, so it knows what was done, what comes next and why. The owner's session only coordinates. See `docs/superpowers/phase-sessions.md`.
