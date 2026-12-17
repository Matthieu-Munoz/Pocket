# Pocket: notes for coding agents

Personal budget app. Monorepo: `apps/web` (Next.js 16, also the API), `apps/mobile` (Expo SDK 58, Android), `packages/shared` (zod schemas, types, money helpers), `packages/db` (Drizzle + Postgres). See README.md.

- Read `apps/web/AGENTS.md` before touching Next.js code and `apps/mobile/AGENTS.md` before touching Expo code: both frameworks are newer than most training data.
- Money is integer cents everywhere (`@pocket/shared` money helpers). No floats for amounts.
- API contracts live in `packages/shared` as zod schemas; web route handlers and the mobile client both use them.
- Schema change → edit `packages/db/src/schema.ts`, run `pnpm db:generate`, commit the SQL in `packages/db/drizzle/`. Never edit an applied migration.
- Add Expo packages with `npx expo install <pkg>` from `apps/mobile`, not `pnpm add`.
- CI runs locally only: `pnpm verify` (add `--docker` before a deploy). No GitHub Actions workflows.
- Web E2E: `pnpm --filter @pocket/web e2e [spec…]` runs on a production build, each spec file on its own database and server, in parallel; a targeted run runs only that spec (plus `plan.spec.ts` for the on-plan specs). `--dev` runs `next dev`. Screenshots only with `E2E_SHOTS=1` (into `/private/tmp/pocket-shots/<folder>`); see `apps/web/e2e/world.ts`.
- Never commit `.env*` files except `*.example`.
- **Each phase runs in its own session, from kick-off to ship, never in the session the owner talks to.** That session first reads the roadmap and the earlier phases' outcomes, so it knows what was done, what comes next and why. The owner's session only coordinates. See `docs/superpowers/phase-sessions.md`.
- **Locked screen designs** are in [docs/design/prototypes](docs/design/prototypes/README.md): the owner's rules for every screen, and the clickable Home, Comptes, Plan, Activité, À venir, Rapports, Clôture, Point de la semaine and Abonnements prototypes with screenshots. Read it before planning, building or reviewing a screen. A newly locked prototype is saved there too.

## graphify

The repo has a knowledge graph of the code and the docs (spec, design, plans) in `graphify-out/` (gitignored). Lane worktrees get it as a symlink to the main checkout's copy (`scripts/swarm/lane.sh`).

- Before a grep, search or source-file read for a codebase question, run `graphify query "<question>"`, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read located. `graphify path "<A>" "<B>"` traces a relationship, `graphify explain "<concept>"` explains one node, `graphify section "<heading>"` prints a Markdown section without opening the file.
- `graphify-out/GRAPH_REPORT.md` is for broad architecture review only (god nodes, communities, surprising links).
- The git hooks (`graphify hook install`, local to this machine) rebuild the code part of the graph after every commit, checkout or merge in the main checkout; linked worktrees skip it. After you change docs, or code outside a commit, run `graphify update .` from the main checkout (AST only, free). A doc change needs `/graphify --update` to re-extract its concepts.
- Missing graph (fresh clone): run `/graphify .` from the main checkout, then `graphify hook install`.

## Pocket motion requirement

For every Pocket UI task or review, follow [pocket-motion](.agents/skills/pocket-motion/SKILL.md) before edits and [pocket-motion-authoring](.agents/skills/pocket-motion-authoring/SKILL.md) for missing or changed interactions. Run `graphify query` before source exploration. Identify approved IDs, inspect the offline previews and check both platform owners, including native or still cases. Preserve resting UI, outcomes, reduced motion and accessibility.

Follow the [review protocol](docs/design/motion/references/review.md). Run `pnpm motion:impact --base <base>`, record affected files, then `pnpm motion:check` and `pnpm motion:test`. Include a Motion report with IDs, decisions, checks, visual and device evidence and outstanding gaps. Treat missing decisions, unapproved designs or unsupported verification claims as important findings. For a lane outside UI scope report “No Pocket UI changes”.
