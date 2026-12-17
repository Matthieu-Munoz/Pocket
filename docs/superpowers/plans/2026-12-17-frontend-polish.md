# Front-end polish round: map, audit, review, fix, verify

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Orient with `graphify query` before reading code (CLAUDE.md § graphify). The audit's own deliverables are in [`AUDIT/`](../../../AUDIT/SUMMARY.md); this plan is the record for later sessions.

**Goal:** the owner's words, 17 December 2026: "Turn it into a polished, consistent, production-quality application", by a coordinated swarm that maps the whole front end (web `apps/web`, Android `apps/mobile`), audits everything, critically evaluates every finding and fixes accordingly, then verifies until a full pass finds nothing meaningful. The owner left right after asking and asked for full autonomy.

**Architecture:** no new architecture. The design system already has one source of truth (`docs/design/tokens.json` → `packages/tokens` → web CSS variables and the Android theme); the round enforces it, fixes defects at the shared component first, and polishes screens toward their locked prototypes, never away from them.

**Branch:** `polish-audit`, cut from `main` at `03e204f2`. The swarm scripts name a round's base `<round>-round` and its lanes `<round>/<lane>`, and git can't hold `polish-audit` beside `polish-audit/<lane>`, so the round is called `polish` and `refs/heads/polish-round` is a symbolic ref to `polish-audit` (removed at the end). Nothing is pushed, merged into `main`, deployed or published: those wait for the owner.

## What this round takes from earlier ones

- `main` at `03e204f2`: Home, Comptes, Plan, Activité, À venir and Abonnements redesigns built and shipped on both apps; the Rapports, Clôture and Point de la semaine prototypes are locked (17 December) — see _Decisions_ for what was found built.
- Phase 7's polish lane carried items (roadmap, _From the audit round_ and _Left by local-first_): read by the auditors and either fixed here or carried again with a reason.

## Decisions

Numbered as in [`AUDIT/decisions.md`](../../../AUDIT/decisions.md), which holds the full log with reasons.

## Waves

Filled in as the round runs.

## Outcome

Filled in as the round runs.
