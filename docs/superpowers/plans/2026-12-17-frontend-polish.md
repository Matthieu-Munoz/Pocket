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

The audit (Phase 1 map, Phase 2 eleven auditors, Phase 3 two reviewers and a consolidator) produced [`AUDIT/findings.md`](../../../AUDIT/findings.md): 185 findings under 30 root causes. Its _Fix lanes_ section is the lane cards: each lane's task is its row there (findings, owned paths, dependencies, checks) and every finding ID in that row, read in the ledger's _Findings_ and _Root causes_ tables. Lanes run with `pocket-wave` (`phase: "polish"`, lanes `polish/<lane>` from `polish-round` = `polish-audit`).

| Wave | Lanes                                                                                                                                    | Starts after                          |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| A0   | tokens-shared (docs, tokens, `packages/shared` copy and helpers; the orchestrator's paths, delegated to one lane)                        | the ledger                            |
| A    | web-kit ‖ web-objects ‖ android-kit ‖ android-objects                                                                                    | A0 merged                             |
| B    | web-today ‖ web-plan ‖ web-money ‖ web-months ‖ android-today ‖ android-plan ‖ android-money                                             | A merged, ratchet allow-lists checked |
| V    | fresh verifiers (web tour and click pass, emulator pass, re-audit against the ledger), then fixes, until a pass finds nothing meaningful | B merged                              |

Rules for every lane, beyond `pocket-lane.md`: the ledger's _Rules for every lane_; locks win (D1); D2's three screens are not moved toward or away from their locks; no schema, contract or engine change (D3) beyond the two engine files tokens-shared owns for the require cycle; motion receipts for every touched UI file (D4); targeted checks while building, the full `pnpm verify` once per wave by the orchestrator in a clean worktree.

## Outcome

### Outcome of the audit (17–18 December)

- Map: [`AUDIT/app-map.md`](../../../AUDIT/app-map.md). Screen tours: web `apps/web/e2e/audit-tour.spec.ts` (every route, 360/768/1024/1440, light and dark, console, overflow and axe: all clean before the round) and `audit-clicks.spec.ts` (522 controls activated, no console or page error); Android, 147 emulator shots at 1.0 and 2.0, light and dark, with logcat.
- Eleven auditors, two reviewers, one consolidator: 218 raw findings → 185 in [`AUDIT/findings.md`](../../../AUDIT/findings.md), 0 critical, 20 major, 111 minor, 54 polish, under 30 root causes. The biggest: 23 Tailwind default classes that make no CSS because the token theme resets their scales (RC1), focus rings cancelled by `outline-none` (RC2), Android money strings that skip the U+202F widening (RC8), the object type sizes the locks use but tokens lacked (RC4).
- Rapports, Clôture and Point de la semaine run their pre-lock designs on both apps; rebuilding them is a phase of its own (D2).
- Baseline `pnpm verify` on `03e204f2`: green, E2E 437 passed, 1 skipped (D7).

### Outcome of wave A0 (18 December)

tokens-shared merged (`2b260dba`): object type roles, `narrow` (300) and `compactSmall` (390) breakpoints, palette roles for the locks' segment, month and rule colours (contrast exemption D8), tray shadow, object scrim, hatch and stroke tokens, empty-state lock sizes; in `@pocket/shared`, `plural`, `dayOrdinal`, `parisTime`, the copy objects `OUTLOOK_COPY`, `SUBSCRIPTIONS_COPY`, `ACTIVITY_COPY`, `FAILURE_COPY` and their sentence helpers, the plan band order fixed, the engine's `first-month` ↔ `schedule` cycle broken without a figure change, and a guard (`format/words-guard.test.ts`) against hand-written plurals, with a ratchet on 11 left in `api/`, `keys/` and `views/` files. Open nits carried: `OUTLOOK_COPY.linesMonth` keeps the app's _Mois des lignes_ where the À venir lock's scrubber says _Mois affiché_. Cost: weighted 6.32M, 4 agents.
