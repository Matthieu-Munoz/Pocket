# Phase 7: Release (v1 done) Implementation Plan

> **Kick-off (14 December 2026), waiting for the owner's review.** `phase-7` was cut from `main` at `f7075121` (local-first shipped, `0da9b433`, APK 1461). Nothing runs before the owner answers the [open questions](#open-questions-for-the-owner): wave K's polish copy and wave 7b's screens depend on the 13 design questions, and the perf-pass's targets on what the owner notices.

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify), and put that rule in every subagent prompt that explores code.

**Goal:** v1 is done: every pass of the roadmap's [Phase 7 card](2026-12-08-v1-roadmap.md#phase-7-release) run on the local-first app (resilience, sync, security, perf, a11y, polish), each finding fixed or put to the owner, then the ship: `pnpm verify --docker`, backup, deploy, production smoke test, a release APK (`versionName` 1.0.0) through the in-app update, and the [definition of done](../../spec/04-v1-scope.md#definition-of-done-for-v1) ticked by the owner.

**Architecture:** no new feature and no contract change unless a finding needs one (then the orchestrator lands it, §3.4). The passes are cross-cutting, so lanes own **layers**, not passes: wave 7a's four lanes each own a disjoint slice of the code (shared store and commands; the two sync runners; the server, crypto and deploy; the engine and views plus benchmarks) and run their pass there, filing what they find outside it; wave 7b's four screen lanes run the a11y checklist and the polish on the screens they own and fix what 7a filed for them. Every finding gets an id in this plan's [findings ledger](#findings-ledger) (`R` resilience, `Y` sync, `S` security, `F` perf, `A` a11y, `P` polish), so nothing found is lost between waves.

**Tech stack:** as local-first. Possibly, on the owner's word (question 5): the Expo SDK 58 patch updates and Next 16.5.1. No new library is planned; a property-test or stress tool beyond `fast-check` is asked for in a lane's report.

**Spec:** the roadmap's Phase 7 card in full (with _After local-first_, _Left by local-first_, _From the audit round_); [10-accessibility.md](../../design/10-accessibility.md) (its testing checklist); [06-motion-haptics.md](../../design/06-motion-haptics.md); [patterns.md](../../design/patterns.md); the [local-first design](../specs/2026-12-11-local-first-e2ee-design.md) §6–§12 (§10 is the threat model, §12 the test matrix); [pocket-controls.md](../../design/components/pocket-controls.md); [09-content.md](../../design/09-content.md).

---

## What this phase takes from earlier ones

- **Local-first** ([plan](2026-12-11-local-first.md), every _Outcome_ and _Shipped_): each device holds the whole budget in an encrypted local store (`packages/shared/src/local/`, journal plus sealed snapshot), commands in `packages/shared/src/commands/`, bundles in `views/`; the phone's controller and hooks in `apps/mobile/src/data/local-store/`; the web's one store per tab (`LocalStoreHost`, leader tab, `apps/web/src/local/`); the relay, devices, keys, pairing and auth on the server; sync on and off with a data home; the `.pocket` backup and the app lock. The Phase 6 operation queue, bootstrap cache and sync-status count are gone, so the resilience tables describe the store's machines instead. Production runs `0da9b433` with migrations 0008–0011; the legacy domain tables are read-only (`POCKET_LEGACY_READ_ONLY=1`) until CD1 step 2.
- **What the owner still owes from local-first** (its _Shipped_): the in-app update to 1461, the migration of design §11 on the phone (figures to the cent, the web paired, the recovery rehearsal on a wiped emulator), and the app lock over an open sheet. CD1 step 2 (dropping the 14 legacy tables, `sync_ops` and the legacy routes) waits for the owner's word after the first real close on the new store (décembre closes on 4 janvier 2027) and at least 14 days. **This phase does not wait for it** (question 6): it ships without CD1 step 2, and the security pass checks the legacy routes as they stand.
- **Measured already:** the cold start with 10 000 records on `emulator-5554` (one vCPU, host load 4–6): a median of 208 ms at launch, 124 ms once the app's own launch work is done, 1 063 ms without the snapshot. The perf-pass measures it on the owner's phone.
- **The audit round** ([plan § Gate](2026-12-11-audit-round.md#gate)): the 13 design questions (question 1), the 3-second test's partials and misses (A2, C2, C7, P3, P4, P12, R1 partly; A4, M4, S8 not met), its follow-ups for polish and the a11y-pass, and its screenshots as the polish pass's starting point. The undecided findings (X1, X2, X4, X8, Y1, H2, M2–M6, V1, V3, V4, A3–A5, S7–S10, the subscriptions row) stay in the backlog: polish changes no layout.
- **Phase 6** (its _What this phase hands on_ and wave outcomes): the update reducer, the notification scheduler and the check-in's done state are pure machines meant for the resilience tables; the export's CSV cells starting with `=`, `+`, `-` or `@` aren't neutralised; `GET app/release` is for the security pass; TalkBack reads every percent of the APK download; TalkBack on the check-in, _Réglages_ and the update dialog; the export's time on a year of data; `versionName` to 1.0.0 at the ship; web-checkin, web-settings and mobile-settings nits; the check-in engine's edge weeks.
- **Phase 5:** the year grid's ARIA grid and the close's steps under TalkBack.
- **Phase 2 hardening** (line 54): the mobile leftovers for polish: raw literals in mobile styles replaced by tokens, the select menu's width, the Add icon in the arc, `Screen`'s scroll props.

[Where the carried items go](#where-the-carried-items-go) places each one.

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and [local-first § Global Constraints](2026-12-11-local-first.md#global-constraints) applies. In particular, for this phase:

- **No new feature, no flow or layout change** beyond what the owner decides in the open questions. A pass that finds a design gap lists it for the owner (ledger, status `owner`) instead of inventing it. "Auto-save" means the existing saves and the sync; forms that save without _Enregistrer_ are out (card, sync-pass).
- **A bug gets a failing test first**, then the fix (superpowers:test-driven-development). A finding that can't be tested says why in the ledger.
- **Every finding has a ledger row** (id, pass, where, severity, status `fixed` / `filed → <lane>` / `owner` / `accepted`), written by the lane in its report and copied into this plan by the orchestrator at the merge.
- **Measurements come from release builds** (the phone) and production builds (the web, `next build`), never from dev builds, each figure with its device, build and load, before and after.
- **Crypto values, record formats and the vectors don't change** (`packages/shared/src/crypto/vectors.ts`). A perf idea that would change a pinned vector (the ASCII-only snapshot) is put to the owner, not taken.
- **Nothing is dropped silently, no key in a log** (local-first's constraints) hold for every fix.
- Don't edit `package.json`, `pnpm-lock.yaml`, `apps/mobile/app.json`, `apps/mobile/app.config.ts`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/shared/src/local/records.ts`, `packages/shared/src/commands/types.ts`, `packages/shared/src/crypto/{types,vectors}.ts`, `packages/shared/src/fixtures/**`, `packages/tokens/**`, `docs/design/09-content.md` (orchestrator). A lane that needs one asks in its report.
- Tokens only; UI copy only from 09-content; French typography.
- Lane ends green: `scripts/swarm/check.sh`; web lanes also the E2E specs they touch, with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to `/private/tmp/pocket-shots/p7-<lane>/`, `rmdir` when done.

## Review Focus

1. **Never lose or duplicate a write under abuse.** Double taps on every primary button; the app killed between the command and the commit, between push and acknowledge, mid-pull; airplane mode toggled mid-request; a retry after a timeout; the clock set to 2030 and back; the time zone changed; midnight in `Europe/Paris` on a budget month's first day; the web and the phone writing the same record at once; a sync landing while a sheet is open. Expected: every write exists once, on every device, and both apps show the same figures to the cent. Tests: Tasks R1–R3, Y1, Y2; the gate's stress run.
2. **A sync never interrupts.** A pull that changes figures while the Add sheet has a typed amount, while the line editor is open, while Activity is scrolled to March: the amount stays, the sheet stays, the scroll stays, focus stays; the figures change in place with the "number settles" motion. Tests: Task Y2 (component tests on both apps), Task Y3 (slow network on the emulator).
3. **Nobody reads the budget but its owner.** An anonymous request to every route (the legacy reads included), a session of another Pocket, a revoked device, a CSRF attempt on the web sign-in, a deep link that would write, the recents screenshot, a dev door in a release build, a secret in the APK or the images. Expected: 401/403/410 with no data, nothing written without a tap, no secret. Tests: Tasks S1–S4.
4. **Fast with years of data.** Cold start to a still Home with 10 000 records on the owner's phone ≤ 300 ms of store open (the spike's budget, 150 ms on the emulator), Activity scrolling a year at 60 fps, a tab switch with no dropped frame, Home rendering once per sync, the web's first unlock and first sync with a year. Tests: Tasks F1–F3; the gate's phone measurements.
5. **Usable without sight, at 200 %, by keyboard.** TalkBack through every screen (the phrase grid, the QR screens with the 12-word alternative, the data-home popup, the lock, the year grid, the close's steps, the update dialog's progress read once per 10 %), Android at 200 % with no clipped amount, the web by keyboard alone at 320 px and 200 % zoom with axe at zero. Tests: Tasks WA1, MK1, MT1, MP1.

## Waves

| Wave | Lanes (parallel)                                                                             | Starts after                                                              |
| ---- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| K    | orchestrator: K1 (owner's answers into the docs), K2 (dependencies), K3 (legacy reads)       | the owner's answers to the open questions                                 |
| 7a   | resilience, sync, security, perf                                                             | K committed on `phase-7`                                                  |
| 7b   | web-screens, mobile-kit, mobile-today, mobile-plan, core (added at the merge of 7a)          | 7a merged and the between-waves step (the ledger's `filed` rows assigned) |
| 7c   | shared, web-finish, mobile-finish (added at the merge of 7b)                                 | 7b merged and its between-waves step                                      |
| Gate | orchestrator: verify, the stress and slow-network runs, the owner's phone, the 3-second test | 7c merged                                                                 |
| Ship | orchestrator: push, merge, backup, deploy, APK 1.0.0, production checks                      | the owner's word                                                          |

Lane branches `p7/<lane>` from `phase-7` (`scripts/swarm/lane.sh new 7 <lane>`), run with the `pocket-wave` workflow by `scriptPath` (`.claude/workflows/pocket-wave.js`, `phase: 7`), merged into `phase-7` by the orchestrator after review. Emulator lanes take the lock in turn: in 7a sync (Y3), then resilience (R3, its stress script's dry run), then perf (F2); in 7b mobile-kit, then mobile-plan, then mobile-today.

**Why two waves and eight lanes, not the card's seven passes in one:** the passes cut across the whole code, and two lanes may never edit the same file. So 7a's lanes own layers below the screens and run the find-and-fix passes there (the card asks for those first, "so [polish's] screenshots show the fixed app"); 7b's lanes own the screens and run a11y and polish there, plus whatever 7a filed against a screen. The ship is the orchestrator's, as in every phase. The card's _perf-pass_ is split the same way: 7a measures everything and fixes below the screens; a render or list fix on a screen goes to its 7b lane.

**Between waves** (orchestrator): merge, `pnpm verify` in a clean worktree, regenerate the graph, copy every lane's findings into the ledger, give each `filed` row a 7b lane, put the `owner` rows to the owner (one message), update this plan's Outcome.

**Cost, for scale:** local-first's waves cost 23 to 58 M weighted tokens each (`wave-cost.py`); the emulator lanes were the dearest. Expect about 25 M for 7a and 45 M for 7b, plus the gate's emulator runs.

**Gate:** see [Gate](#gate).

## Decisions taken for this phase (orchestrator)

### Lanes and what they own

| Lane                  | Owns (may edit)                                                                                                                                                                                                                                                                                                                                                                                                                       | Pass                                                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **resilience** (7a)   | `docs/design/states.md` (new, linked from patterns.md by the orchestrator), `packages/shared/src/{commands,migrate,export}/**` except `commands/types.ts`, `apps/mobile/src/{keys,safety,sync-mode,update,notifications}/**` logic files (`*.ts`, not their `.tsx` screens), `apps/web/src/{keys,sync-mode}/**` logic files, `scripts/stress/**` (new)                                                                                | resilience; the export's formula cells (security finding, but in its files)                                                      |
| **sync** (7a)         | `packages/shared/src/local/**` except `records.ts` and `types.ts`, `apps/mobile/src/data/**`, `apps/web/src/local/**`, `apps/mobile/src/ui/sync/**`                                                                                                                                                                                                                                                                                   | sync; the store's machines' fixes resilience files                                                                               |
| **security** (7a)     | `apps/web/src/server/**`, `apps/web/src/app/api/**`, `apps/web/src/proxy.ts`, `apps/web/next.config.ts`, `apps/web/src/instrumentation.ts`, `packages/shared/src/crypto/**` except `types.ts` and `vectors.ts`, `deploy/**` (scripts only; the VPS changes on the owner's word), `scripts/verify.sh`, `docs/audits/2026-12-14-security.md` (new)                                                                                      | security                                                                                                                         |
| **perf** (7a)         | `packages/shared/src/{engine,views,ui}/**` (perf fixes only, every figure unchanged), `scripts/perf/**` (new), `apps/mobile/src/dev/**` (benches, behind the existing build-time guards)                                                                                                                                                                                                                                              | perf: measures everything, fixes below the screens                                                                               |
| **web-screens** (7b)  | `apps/web/src/{app,ui,lib}/**` except `app/api/**`, `apps/web/src/{keys,sync-mode}/**` `.tsx` files, `apps/web/e2e/**`                                                                                                                                                                                                                                                                                                                | a11y, polish, the owner's web decisions, filed web findings                                                                      |
| **mobile-kit** (7b)   | `apps/mobile/src/ui/{system,pocket,bars,splash}/**`, the files at the root of `apps/mobile/src/ui/` (`motion.ts`, `font-scale.ts`, `theme.tsx`, `settle.ts`…), `apps/mobile/src/app/{_layout,kit,+native-intent}.tsx`, `apps/mobile/src/app/(tabs)/_layout.tsx`                                                                                                                                                                       | polish's kit leftovers (raw literals, select width, the Add icon, `Screen`'s scroll props, the dock), motion, font-scale restack |
| **mobile-today** (7b) | `apps/mobile/src/ui/{home,activity,add,emoji,close,ahead,checkin,settings,subscriptions,account}/**`, `apps/mobile/src/app/(tabs)/**` except `_layout.tsx`, `apps/mobile/src/app/{transaction,close,after-close,phrase,pair,sync}/**`, `apps/mobile/src/app/{add,check-in,settings,subscriptions,sign-in,first-run,migration,devices,restore,revoked}.tsx`, the `.tsx` screens of `apps/mobile/src/{keys,safety,sync-mode,update}/**` | a11y, polish, the owner's Android decisions on these screens                                                                     |
| **mobile-plan** (7b)  | `apps/mobile/src/ui/{plan,setup,accounts}/**`, `apps/mobile/src/app/{plan,setup,accounts,pots,loans,line}/**`                                                                                                                                                                                                                                                                                                                         | a11y, polish, the owner's Android decisions on these screens                                                                     |

A path no lane owns (the shared kit of `apps/web/src/ui/{system,pocket}` is web-screens'; `apps/mobile/src/ui/` folders not listed) goes to the orchestrator; a lane that needs it asks. Before wave 7a starts, the orchestrator checks the lists against `git ls-files` and assigns anything left over.

### How a pass finds things

- **resilience** reads each machine's code, writes its table (states, events, transitions, guards) into `states.md`, marks every missing or unreachable transition, and pins every transition with a test (reducer tests; `fast-check` where the machine has orderings). The machines: the phone's controller (`open`, `startWithKey`, `wipe`, one at a time; `keyMissing` and the asides), the web's leader tab and its `failed` state, unlock and key, the first envelope (`held`, accepted, `refused` → pairing), pairing, sync mode and the data home (cloud, local, switching, stopped copies), the migration's first run (`migrateFromLegacy`), the outbox and cursor (owned by sync, tabled by resilience), the app lock, the update reducer, the notification scheduler, the check-in's done state, Add's draft (both quick-add screens, edit mode), the month close (close, reopen, reclose, _Disponible en ligne_), pending transfers (created, edited, done, undone, deleted, restored, dismissed), automatic lines (unlogged, logged, deleted, _à valider_), setup's resumable steps, the month switcher's away state, offline and online. The splash up to `ready` and Add's draft are screen state: resilience tables them, mobile-kit and mobile-today fix what is filed.
- **sync** lists every place the person waits on a save or a sync, with timings (the emulator's slow network profile, Chrome's _Slow 4G_), and checks the four "never"s: never moves the scroll, steals focus, closes a sheet or replaces what is typed.
- **security** writes the threat model as design §10 has it, updated to what shipped, then checks the card's list (server, transport and VPS, phone, supply chain) and the crypto review list; every check is a test where code can hold it (headers, routes, the bundle), or a line in `docs/audits/2026-12-14-security.md` with how it was checked.
- **perf** measures first, then fixes the top costs in its layer; each figure before and after in the ledger. What the owner notices (question 2) comes first.
- **a11y** (7b) runs the 10-accessibility checklist on every screen the lane owns, TalkBack on the emulator, keyboard and axe on the web.
- **polish** (7b) applies 06-motion-haptics and the motion tokens to every screen (small actions answer, no jump), the kit leftovers, the audit's follow-ups, and the owner's decisions of question 1. It lists what the spec doesn't cover instead of inventing it.

### Checked at kick-off (14 December)

1. **Branches.** Local `main` was at `adf2f9f0`, behind `origin/main`; fast-forwarded to `f7075121` (all of local-first) and `phase-7` cut from it. `git log 0da9b433..main`: only `f7075121` (docs).
2. **The legacy reads are still open.** `refusedLegacyWrite` (`apps/web/src/server/legacy/read-only.ts`) refuses writes with 410 but lets `GET`, `HEAD` and `OPTIONS` through with no session, so the 14 legacy tables (the owner's real budget until CD1 step 2) are still readable by an anonymous request, as the open API was. The card's security-pass says "every route but the public ones needs a session (the open API is closed)". Question 3 proposes closing them now (Task K3) rather than waiting for CD1 step 2.
3. **No security headers yet.** `apps/web/next.config.ts` sets no CSP, HSTS, `frame-ancestors` or `nosniff`, and SRI isn't on. The security lane's Task S2.
4. **`docs/design/states.md` doesn't exist.** The resilience lane writes it.
5. **Supply chain.** `pnpm audit --prod`: no known vulnerabilities. Dependabot: 0 open alerts. `npx expo install --check` wants six patches: `@expo/ui` 58.1.2, `expo` 58.1.3, `expo-camera` 58.0.15, `expo-file-system` 58.0.18, `expo-router` 58.1.0 (a minor), `expo-sqlite` 58.0.19. Next is 16.5.0; 16.5.1 is out. Question 5.
6. **Dev doors.** `dev/crypto-selftest` and `dev/store-bench` load through `src/dev/pages.ts` behind build-time guards, and `scripts/verify.sh` fails if their markers reach the release bundle (local-first wave LC). Task S3 keeps that check and adds the web's.
7. **Already done, not repeated:** `allowBackup: false` (`app.config.ts`); `fontScale` in `configChanges` (`plugins/font-scale.js`, Phase 5); the release key and its pinned certificate (Phase 6).
8. **Moot after local-first** (from the earlier plans' hand-ons): the sync status's queue count and _Synchronisé à_ (rebuilt as the outbox and quarantine), a queued `checkIn.done`'s timestamp and a queued _Ignorer_ for pending transfers (local records now), the weekly notification's lock-screen figures (it carries none), Dependabot (0 alerts). Probably moot, each checked by its lane: the check-in's balance read at load (one store per tab), `updatePendingTransfer`'s missing log row, the pot-unarchive 409's message.

### Open questions for the owner

1. **The 13 design questions from the audit round** ([audit plan § Gate](2026-12-11-audit-round.md#gate)). Polish changes no layout, so 7b builds only what you decide here. A recommendation for each; answer "as recommended", or per number.

   | #   | What                                                                                                                              | Recommended                                                                                                                     |
   | --- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
   | 1   | Ahead's rows are rounded to the euro per cell, so they don't add up to the rounded margin (583 vs 582)                            | Keep as is: each cell is the true amount rounded, the exact one is in its tooltip; a forced sum would show a wrong margin       |
   | 2   | _− 0,00 €_ rows in an empty month's close equation                                                                                | Hide a zero row; the result row always shows                                                                                    |
   | 3   | Two real-amount columns in the web close at compact width                                                                         | One amount column at compact width (the real amount); the planned amount moves under the line's name                            |
   | 4   | The web over-plan tag breaks the _Prévu_ column                                                                                   | The tag moves under the line's name, the column keeps its alignment                                                             |
   | 5   | Web dialog titles scroll away (only the footer is pinned)                                                                         | Pin the title too, as Android's sheets do                                                                                       |
   | 6   | One pot, two wordings (_prélevé en juillet_ on Comptes, _objectif juillet_ in setup) and two avatars                              | One wording, _objectif juillet_ (_prélevé_ stays for bills), and the pot's own icon on both                                     |
   | 7   | Web Comptes cramped at 375 px; Plan's list narrow at 1 440 px (P9)                                                                | Comptes at 375 px: the amount under the name, one column. Plan at 1 440 px: the list pane widens with the window (up to 480 px) |
   | 8   | A band and its only group repeat the same name and figure (_Revenus 2 580 €_ twice)                                               | When a band holds one group of the same name, show the band alone                                                               |
   | 9   | The override strip compares with the usual amount (_au lieu de 120 €_) while décembre plans 150 € with its carry                  | Compare with what the month plans before the change: _au lieu de 150 €_                                                         |
   | 10  | Android at 200 %: Plan's receipt stacks and _Marge prévue_ loses its lead; the instalment form leaves a sliver above the keyboard | From 150 %, the receipt shows _Marge prévue_ first; the instalment strip scrolls with the form instead of being pinned          |
   | 11  | Android close step 2 shows no figure before scrolling; the pinned _Continuer_ covers the equation's start                         | The result (777,82 €) first, above _Toutes les lignes_; the list gets bottom padding the height of the pinned button            |
   | 12  | Android Comptes: the pots' balances outweigh their account's                                                                      | Pots in the body style, the account in the title style, as the web does                                                         |
   | 13  | The line editor keeps a past start month (_à partir de janvier_)                                                                  | Leave out _à partir de_ when the start month is past                                                                            |

   Also from the audit: (14) a negative _Non attribué_ when the pots hold more than the account (both apps agree). Recommended: show it as a sentence, _Les poches dépassent le solde de 20 €._ (a new string; _poches_ is the glossary’s word, as setup’s existing _Les poches dépassent le solde du Livret A de 120 €._), not a negative figure. (15) The 3-second test's three misses: A4 (the loan row reads _33 paiements sur 48_), M4 (Home's banner pushes the hero down; at 200 % banner and hero fill the screen), S8 (_Espèces / Espèces_). Recommended: A4 reads _Encore 15 paiements, jusqu’en mars 2028_ (a new string); S8 shows the account once when it equals the group; M4 stays as drawn (moving the banner is a layout change for the backlog). (16) From local-first: the Android sign-out dialog uses Expo UI's field and Compose text buttons inside an `AlertDialog`, which pocket-controls.md and D31 rule out. Recommended: a form sheet with Pocket's field and one primary button.

2. **Performance: what do you notice?** Your line of 11 December ("audit and optimize the entire app for better…") was cut off. Before measuring: what feels slow or heavy today, on the phone and on the web? For example the launch, a tab switch, Add opening, Activity's scroll, the web's unlock or first load, the sync, the battery. The perf lane measures those first, then the card's list.
3. **Close the legacy reads now?** (Checked at kick-off, point 2.) Recommended: yes, Task K3 before wave 7a: every legacy `GET` needs the legacy owner's session (the phone's migration check already signs in first), and a small deploy on your word, with a backup first. Alternative: leave them open until CD1 step 2 drops them (after the 4 janvier close and 14 days).
4. **Your phone.** Did the in-app update to 1461, the migration (figures equal on the phone and the web, the web paired) and the recovery rehearsal happen? Is the app lock checked over an open sheet? The gate measures the cold start on your phone and needs the migration done; if it isn't, the gate waits for it.
5. **The patch updates.** Recommended: install the six Expo patches and Next 16.5.1 in Task K2 (the ship builds a new APK anyway), re-run the crypto self-test on the emulator. Alternative: ship on the current versions.
6. **CD1 step 2 and the ship.** Recommended: ship v1 without it; CD1 step 2 stays its own step on your word after the first real close and 14 days. The security pass checks the legacy routes as they are (closed by question 3, or open).
7. **Backups on the VPS.** After CD1 step 2 the nightly dumps hold ciphertext and account rows only (design §11 step 7). Recommended: no extra encryption; the security lane checks their permissions (owner only) and the 14-day retention, and the plaintext dumps from before the migration are deleted on CD1 step 2's day, one kept `age`-encrypted for 30 days on your Mac.
8. **Two provisional decisions from local-first** (wave LC, _Decided at the merge_): a phone with Phase 6 data whose account isn't the legacy owner marks the migration done and goes to the first run; your phone without Phase 6 data pairs instead of migrating. Recommended: confirm both.

### Decided 15 December

The owner handed every open question to this session: _"Go on, let's answer everything, make the best decision, choose what's best based on everything so far, fill in all the gaps yourself"_ (relayed verbatim by the owner's session, 15 December). Each answer below is **decided by the session on the owner's delegation, 15 December**. The v1 ship itself (push, merge to `main`, deploy of v1, APK 1.0.0) still needs the owner's word at the gate; the delegation covers these questions only.

1. **The 16 design questions: as recommended**, every row of the table and items 14–16. Why: each recommendation keeps the true figure (1, 9, 14), removes a repetition or a misleading zero (2, 8, 13, S8), or brings one app in line with the other or with pocket-controls (5, 6, 12, 16), and the layout changes are the smallest that fix the measured problem (3, 4, 7, 10, 11). M4 stays as drawn and goes to the backlog: moving Home's banner is a layout change v1 doesn't need. New strings (14, A4) are written by K1 into 09-content under the same delegation.
2. **Performance: the owner named nothing.** The perf lane measures the card's own list, in this order: Android cold start and tab switches (F2), then the web's first unlock and first sync (F3), then the decrypt cost of 10 000 records (F1 and F2: open, snapshot read, journal replay). The rest of F1–F3 follows.
3. **Close the legacy reads now: yes**, Task K3 with its deploy (backup first, production checked after). Why: the owner's real Phase 6 budget is readable by any anonymous request until CD1 step 2, weeks away; the fix is one guard, and the phone's migration already signs in before it reads.
4. **The owner's phone (a fact, checked over SSH on 15 December, not decided):** production holds one user, one Pocket, one device (_Pixel 7 Pro_, registered 14 December 21:00 UTC, not revoked), one key envelope and 39 sync records: the phone signed in, migrated and uploaded. No second device: **the web isn't paired yet**. The recovery rehearsal and the app lock over an open sheet can't be seen from the server. These stay owner steps before the gate (the gate's figure comparison needs the web paired); waves 7a and 7b don't wait for them.
5. **The patch updates: yes**, Task K2. Why: patch releases of the SDK and of Next in use, the ship builds a new APK anyway, and the crypto self-test re-runs on the emulator after.
6. **Ship without CD1 step 2: yes.** CD1 step 2 stays its own step on the owner's word after the first real close (4 janvier) and 14 days.
7. **VPS backups: as recommended.** No extra encryption; the security lane checks permissions and the 14-day retention; the plaintext dumps from before the migration are deleted on CD1 step 2's day, one kept `age`-encrypted for 30 days on the owner's Mac.
8. **Local-first's two provisional decisions: confirmed.** Why: a phone whose account isn't the legacy owner has no legacy data to bring, and the owner's own phone without Phase 6 data has nothing to migrate, so pairing is the right path for both.

**Settled while writing them in (K1, same delegation):** item 14 reads _Les poches dépassent le solde de 20 €._, not _cagnottes_: _poche_ is the glossary's one word for a pot, and setup already says _Les poches dépassent le solde du Livret A de 120 €._ A4's count line now carries the end month, so the loan row's meta drops _fin en mars 2028_ (it read twice). The delete-account confirmation, the other one with a typed field, follows item 16 too: a form sheet on Android. M4 (Home's banner) joins the roadmap's backlog.

**Paths no lane listed** (checked against `git ls-files`, 15 December): `packages/shared/src/keys/**` → resilience; `packages/shared/src/api/**`, `apps/mobile/src/crypto/**`, `apps/web/src/proxy.test.ts` → security; `packages/shared/src/fixtures/**` and `apps/mobile/src/app/dev/**` → perf; `packages/shared/src/{domain,format}/**`, `money.ts`, `brand.ts`, `index.ts`, `globals.*` and `apps/mobile/src/test/**` stay the orchestrator's (a lane that needs a change there asks).

### Where the carried items go

| Item                                                                                                                                                                 | From                      | Goes to                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------- |
| The update reducer, notification scheduler, check-in done state as tables                                                                                            | Phase 6 hands on          | resilience R1                                              |
| The check-in engine's edge weeks (a Monday starting a month, 28 Dec → 3 Jan, the setup day)                                                                          | Phase 6 wave 6a           | perf F1 (engine owner)                                     |
| The export's formula cells (`=`, `+`, `-`, `@`)                                                                                                                      | Phase 6 wave 6a           | resilience R2 (export)                                     |
| `GET app/release`, the in-app update's download check                                                                                                                | Phase 6, card             | security S1, S3                                            |
| The legacy `POST sync` step that can reopen if sync goes off then on before the first upload                                                                         | local-first, _Left by_    | security S1                                                |
| The web sign-in's same-origin and `application/json` rule; dev pages out of the release bundle; wave LA's nits (`encodeHandover`'s roster, `sealFile`'s epoch bound) | local-first, _Left by_    | security S1–S3                                             |
| The two-device first-envelope race (409, nothing quarantined), unit-tested only                                                                                      | local-first, _Left by_    | sync Y1, the gate                                          |
| _J’ai mes 12 mots_ skips the first-sync progress; old words shown _Vérifiés_ after a change elsewhere                                                                | local-first, _Left by_    | sync Y1 (state), mobile-today / web-screens (screen)       |
| Export of a stopped aside's changes on Android                                                                                                                       | local-first wave LD       | sync Y1                                                    |
| The web's compact range line shows only _hors ligne_                                                                                                                 | local-first wave LD       | web-screens WA2                                            |
| The app lock's prompt by a 1 s heuristic; the lock over an open sheet                                                                                                | local-first wave LD       | resilience R1 (table), the gate (owner's phone)            |
| Cold start with 10 000 records on the owner's phone; the web's first unlock and first sync; memory with five years                                                   | local-first, card         | perf F2, F3, the gate                                      |
| The export's time on a year of data                                                                                                                                  | Phase 6 hands on          | perf F1                                                    |
| The Phase 2 kit leftovers (raw literals, select width, the Add icon in the arc, `Screen`'s scroll props)                                                             | Phase 2 hardening, card   | mobile-kit MK2                                             |
| Rows restack after a font-scale or display-size change only after a relaunch                                                                                         | Phase 5, audit, quick-add | mobile-kit MK2                                             |
| The dock's pill and label (round 2 item 10): re-measured on a release build                                                                                          | round 2                   | perf F2, mobile-kit MK2                                    |
| Android `RadioGroup` descriptions don't widen U+202F; the set-aside field's €; Épargne's divider; an archived group's band                                           | audit follow-ups          | mobile-plan MP2, web-screens WA2                           |
| TalkBack: the check-in, _Réglages_, the update dialog (percent read every step), the close's steps, _Changer_ (Genre)'s focus                                        | Phases 5–6, audit         | mobile-today MT1, mobile-plan MP1                          |
| The year grid's ARIA grid; the screens the 3-second test couldn't judge (Activity, Add, pot and loan details, P14, P16, P17)                                         | Phase 5, audit            | web-screens WA1, mobile-plan MP1                           |
| The phrase grid, QR screens with the 12-word alternative, the data-home popup, the lock                                                                              | local-first, card         | mobile-today MT1, web-screens WA1                          |
| web-checkin, web-settings nits (offline test, the collapse's jump, the dense balance field, export failure test, the start-day trigger)                              | Phase 6 wave 6b           | web-screens WA2                                            |
| mobile-settings nits (wiring test, archived pot row, Expo UI's `LoadingIndicator`)                                                                                   | Phase 6 wave 6b           | mobile-today MT2                                           |
| _Corriger le solde_ at 200 % (owner round), checked again                                                                                                            | owner round               | mobile-plan MP1                                            |
| `versionName` 1.0.0; `predictiveBackGestureEnabled: true` once back handling is checked                                                                              | Phase 6, card             | the ship (orchestrator) and mobile-kit MK1 (back handling) |
| The 13 design questions, A4, S8, the sign-out dialog                                                                                                                 | audit, local-first        | question 1 → K1 → 7b                                       |
| Android group reordering; the audit's undecided findings                                                                                                             | audit                     | backlog (unchanged)                                        |
| The owner gates: a real close on the phone (4 janvier), the Phase 4 loans                                                                                            | Phases 4–6                | the gate, as far as the calendar allows                    |

### What this phase hands on

- **After v1:** CD1 step 2 on the owner's word; the backlog as the roadmap lists it; any `owner` finding the owner moves to later; error tracking before any Play listing (design §16.16).

---

## Orchestrator, Wave K

### Task K1: the owner's answers into the docs

- [x] **Step 1:** the answers to question 1 into the design docs they change (close.md, ahead.md, plan.md, accounts.md, home.md, the components files), each marked _Phase 7, owner's decision 14 December_; new strings into 09-content (the owner approves any wording this step writes).
- [x] **Step 2:** the answer to question 2 into perf's Task F2 (what to measure first). Commit `docs(design): the owner's polish decisions`.

### Task K2: dependencies (on the owner's word, question 5)

- [x] **Step 1:** from `apps/mobile`, `npx expo install --fix`; `pnpm --filter @pocket/web add next@16.5.1`. `pnpm verify`. A dev build on `emulator-5554` (lock): Home renders, the crypto self-test passes (`pocket://dev/crypto-selftest` → `POCKET_SELFTEST ok`). Commit `chore(deps): Expo SDK 58 and Next patch updates`.

### Task K3: the legacy reads need the owner (question 3)

- [x] **Step 1:** tests in `apps/web/src/server/legacy/`: an anonymous `GET` to every legacy domain route answers 401; a session of a user who isn't the legacy owner answers 403; the legacy owner's session reads as today; the phone's migration check (`migrateFromLegacy`'s `fetchExport` and its summary reads) passes with the owner's session; `health` and `app/release` stay public.
- [x] **Step 2:** implement in `serviceRoute`'s legacy guard. `pnpm verify`. Commit `fix(api): the legacy reads need the owner's session`.
- [ ] **Step 3 (on the owner's word):** backup, `deploy/deploy.sh` of that commit, then `curl` an anonymous `GET /api/accounts` → 401 and `GET /api/health` → 200.
- [ ] **Step 4:** create the lanes of wave 7a (`lane.sh new 7 <lane>`), check the Owns lists against `git ls-files`.

---

## Lane resilience (wave 7a)

**Owns:** see [Lanes and what they own](#lanes-and-what-they-own). **Reads:** the card's resilience-pass with its _After local-first_ and _Left by local-first_ lines; local-first's outcomes (what each machine is, as built); patterns.md; design §7, §8.

### Task R1: `states.md`

- [ ] **Step 1:** one table per machine listed in [How a pass finds things](#how-a-pass-finds-things) (states, events, transitions, guards, the file that holds it), and per machine the transitions that are missing or unreachable, each a ledger row (`R<n>`).
- [ ] **Step 2:** commit `docs(design): the state machines`.

### Task R2: every transition tested, the hostile cases

- [ ] **Step 1:** a test per transition in the files this lane owns (`commands`, `migrate`, `export`, the keys, safety, sync-mode, update and notification logic). Hostile cases, each a test: a double submit of the same command (one write); `migrateFromLegacy` killed after each step (resumes, no duplicate); a pairing expired mid-scan; sync turned off on another device with unsent changes here; the clock set to 2030 and back; the time zone changed; midnight in `Europe/Paris` on a budget month's first day (the close, the automatic materialization, the check-in's week); the update reducer with a cut download and a wrong hash; the scheduler across a zone change. The export's formula cells: a cell starting with `=`, `+`, `-` or `@` is prefixed with `'` in the CSV (a test per character; the JSON untouched).
- [ ] **Step 2:** fix what fails, test first. Machines in another lane's files: ledger rows `filed → <lane>`. Commit `fix: resilience findings` (one commit per machine).

### Task R3: the stress script

- [ ] **Step 1:** `scripts/stress/android.ts`: against a seeded store with the synthetic year, a scripted run over `adb` (random taps on Add and the main buttons, airplane toggles, `am force-stop` between steps, a clock jump), then a pull on the web side (Playwright, the same Pocket) and a figure comparison: every month's _Reste à dépenser_ and every balance equal, no record lost (the run's own log of what it wrote) and none doubled. A dry run of 5 minutes on the emulator (lock). The full run is the gate's.
- [ ] **Step 2:** commit `test: the stress run`.

## Lane sync (wave 7a)

**Owns:** see the table. **Reads:** the card's sync-pass with _After local-first_ and _Left by local-first_; design §7, §8; local-first wave LB–LD outcomes for the runners.

### Task Y1: the store and the runners

- [ ] **Step 1:** tests: the two-device first-envelope race (409, nothing quarantined) on two in-memory devices against a test relay; a 60-day absence pulls and converges with a year of data; the first sync of a new device with a year shows progress and finishes; the conflict note _Modifiée ailleurs, puis remplacée par cette version._ appears on the overwritten side only; a device whose words were changed elsewhere stops showing its old words as _Vérifiés_ once it learns of it (state only; the screen is mobile-today's and web-screens'); _J’ai mes 12 mots_ reaches the first-sync progress state; Android exports a stopped aside's unsent changes (`readAsideOutbox` → the plain export).
- [ ] **Step 2:** fix, test first. Commit `fix(sync): …` per finding.

### Task Y2: never block, never interrupt

- [ ] **Step 1:** the list of waits: every spinner, disabled button and loading state the person can meet after the first launch, on both apps, with timings on a slow network (emulator `-netspeed gsm -netdelay gprs`, Chrome _Slow 4G_). Ledger rows `Y<n>`, before.
- [ ] **Step 2:** tests in the stores and hooks this lane owns: a pull applied while a subscriber holds a draft doesn't replace it; `useBundle` gives a new bundle only when the state changed (Home renders once per sync, not per status change); a sync status change doesn't re-render the screens. Screen-level cases (Add's typed amount, an open sheet, Activity's scroll) are filed to 7b with the test to write.
- [ ] **Step 3:** fix what is in this lane's files; the after timings. Commit `fix(sync): saving and syncing never block`.

### Task Y3: the emulator (lock)

- [ ] Release build, slow network profile: add, edit, delete and plan edits while a pull lands; the emulator and the web writing at once (convergence time); figures equal. Shots in `/private/tmp/pocket-shots/p7-sync/`.

## Lane security (wave 7a)

**Owns:** see the table. **Reads:** the card's security-pass with _After local-first_ and _Left by local-first_; design §9, §10 (threat model, crypto review list); roadmap round 2 (the open API's history); `deploy/README.md`; `~/.claude` memory pointers for the VPS (SSH `pocket-vps`, read-only checks only).

### Task S1: the threat model and the server

- [ ] **Step 1:** `docs/audits/2026-12-14-security.md`: design §10's table updated to what shipped (the legacy routes, the relay, the web's static shell or not), the assets, each adversary's reach.
- [ ] **Step 2:** tests: every route in `apiRoutes` and every `app/api/**/route.ts` answers 401 with no session except `health`, `app/release`, `auth/google/token`, `auth/dev` (refused in production), the Google redirects; the isolation suite covers every route added since wave LA; zod parses every body and query; the 1 MB body limit; the rate limits (sign-in per IP, per user); an error never carries a stack or SQL (a thrown database error → the generic 500 body); CORS closed (no `Access-Control-Allow-Origin`); the web sign-in's same-origin and `application/json` rule; the legacy `POST sync` stays closed once the Pocket is past the migration's check, even after sync goes off then on; `GET app/release` reveals only the release record; no log line holds a blob, a token or a figure (spy on the logger over the relay and auth suites).
- [ ] **Step 3:** fix, test first. Commit `fix(api): security findings`.

### Task S2: the web's headers and the build hash

- [ ] **Step 1:** tests on `next build` output (a production server in the test): HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, a CSP with `script-src 'self'` (and SRI if Next 16.5's `experimental.sri` works with Turbopack: a spike in this step, recorded), `frame-ancestors 'none'`, no inline script, no third-party origin at runtime (Google Identity Services is the exception the CSP names, only on `/connexion`); every E2E still passes under the CSP (run the suite).
- [ ] **Step 2:** `deploy/deploy.sh` publishes the SHA-256 list of the static files next to `/api/health`'s version (`/build-hash.txt`), with a test of the script's output on a fake build. Commit `feat(web): security headers and the published build hash`.

### Task S3: the phone, the bundle, the crypto review

- [ ] **Step 1:** checks on the release APK built from this branch (`publish-apk.sh` in dry-run, or `assembleRelease`): `apktool`'s manifest has `allowBackup=false`, no cleartext traffic, only the main activity exported, the `pocket://` deep links each landing on a screen that writes nothing without a tap (a test per route in `ui/account/routes.ts`); `FLAG_SECURE` while locked; a secret scan of the APK, the web images and the git history (gitleaks or `trufflehog`, whichever `scripts/verify.sh` can run locally; ask before adding a tool); the dev doors absent from both release bundles (`scripts/verify.sh` already checks Android; add the web's `.next` output).
- [ ] **Step 2:** the crypto review list (design §10): the nonce from the platform's CSPRNG on every path (no `expo-crypto` fallback), the AAD parts, padding, the slot HMAC, the phrase checksum, constant-time compares, the vectors on every platform; `encodeHandover` validates the roster it seals; `sealFile`'s epoch bound gets its test. Each item a line in the audit doc with how it was checked.
- [ ] **Step 3:** the in-app update: the download over HTTPS from the same host only, the SHA-256 checked before the installer, a tampered or truncated file refused (tests exist from Phase 6: re-read and extend). Commit `fix(security): phone and crypto review findings`.

### Task S4: transport, VPS, supply chain (read-only checks; changes on the owner's word)

- [ ] **Step 1:** over `ssh pocket-vps`, read-only: the web container and Postgres bound to `127.0.0.1`; the Cloudflare Tunnel the only way in (`ss -tlnp`); SSH keys only; the deploy user's rights; `/opt/pocket-backups` permissions and retention; the web logs hold no blob, token or figure (a day of `docker logs`, grepped); `.env.production` readable by the deploy user only. Each a line in the audit doc; a change needed is an `owner` row with the exact command.
- [ ] **Step 2:** `pnpm audit --prod`, Dependabot, the lockfile only (`pnpm install --frozen-lockfile` in verify); the ANSSI and Play items of design §9.4 restated with their status. Commit `docs(security): the audit`.

## Lane perf (wave 7a)

**Owns:** see the table. **Reads:** the card's perf-pass with _After local-first_ and _Left by local-first_; local-first's spike 2 and wave LB's cold start decision; the owner's answer to question 2.

### Task F1: shared compute

- [ ] **Step 1:** `scripts/perf/shared.ts` (Node, the synthetic year and a five-year world built by commands): timings of `monthInputFor`, `homeBundle`, `planBundle`, `activityBundle` (search), `closeBundle`, `aheadBundle` and the year grid, `exportDataFrom` plus `exportZip`; each figure before. The check-in engine's edge weeks: tests for a Monday that starts a new budget month, the week 28 décembre → 3 janvier, the setup day (owned here: `engine/checkin.ts`); fix, test first.
- [ ] **Step 2:** fix the top costs (memoize per state version, index by month), every engine and golden test unchanged, the after figures. Commit `perf(shared): …` per change.

### Task F2: the phone (lock)

- [ ] **Step 1:** release build on `emulator-5554` with 10 000 records and with five years. **First** (question 2, decided 15 December): cold start and tab switches, then the decrypt cost of 10 000 records (open, snapshot read, journal replay). Then: cold start to a still Home (`POCKET_COLD`, plus first frame), tab switches (the dock's frame monitor: Perfetto or `dumpsys gfxinfo`), Home's renders per sync (a dev counter behind the build guard), Activity's scroll over a year (`gfxinfo` janky frames), memory after an hour of scripted use (`dumpsys meminfo`), SQLite times. What the owner names in question 2 first. Each a ledger row `F<n>` with its before.
- [ ] **Step 2:** fixes in this lane's files; screen fixes filed to 7b with the measurement to repeat. Commit `perf(mobile): …`.

### Task F3: the web

- [ ] **Step 1:** production build, Lighthouse (mobile and desktop) on Home and Activity with a year of data: LCP, INP, CLS; **first** (question 2): the first unlock and the first sync with a year (timings in the E2E, `performance.mark`); bundle sizes per route (`next build` output). Ledger rows, before; fixes in this lane's files, the rest filed to web-screens. Commit `perf(web): …`.

---

## Orchestrator, between waves

### Decided at the merge of 7a (15 December, the orchestrator; the owner's delegation for the gaps)

- **R2, `plan.move` without a key:** no contract change for v1. The move is a relative change of money between two lines, and both apps already save it one at a time; mobile-plan MP2 and web-screens WA2 check the move's busy guard (a double tap moves once, a test each). Every other create is idempotent by its client id (checked on both apps).
- **R4, a trusted today:** fixed in v1 (core C1), not accepted: a phone's clock set forward must not leave transactions dated in the future (a Global Constraint). The corrected clock is what the phone already computes for the relay; before any relay date is known the device clock stands. The gate's stress run keeps its clock jumps and fails on `future`.
- **R7, the lock on the wall clock:** accepted for v1, backlog (a monotonic clock needs a native binding).
- **K2-1 / Y6, R8's warning on four Expo enums:** every store path works on a release build; watched on the owner's phone at the gate, no keep rule yet.
- **Y8, release builds refuse cleartext:** right for production. Test runs of a release build against a local server patch the generated (gitignored) `android/` manifest, as sync did; the gate does the same.
- **F2-4, the snapshot's open at 167 ms on the emulator** (over its 150 ms budget, under the phone's 300 ms): accepted until the gate measures it on the owner's phone; the snapshot's format stays.
- **F3, Lighthouse:** the browser's own performance APIs under Lighthouse's mobile CPU slowdown are enough; no new dependency.
- **The web's legacy check-in service** (`server/services/checkin.ts`, edge weeks): accepted; it serves only the read-only legacy routes.
- **gitleaks:** run by hand at the gate over the history, the web build and the APK (it found nothing in 7a); added to `verify.sh` only if the owner wants a new tool there.
- **Security's lane history:** merged squashed, so its first audit commit (the VPS's open findings in detail) never reaches the remote.
- **S9, deep links that write without a tap:** mobile-kit MK1, first task of 7b; no APK ships before it.

- [x] Merge 7a, `pnpm verify` in a clean worktree, graph update. The ledger: every lane's rows copied in, each `filed` row given a 7b lane and a task, every `owner` row put to the owner in one message. Link `states.md` from patterns.md. Create the 7b lanes. _Outcome of wave 7a_.

### Decided at the merge of 7b (15 December, the orchestrator; the owner's delegation for the gaps)

- **Q9, the override strip with a carry:** the plan adds the carry on top of an override, so typing 200 € on Cadeaux makes décembre 230 €, and the strip says so (_Cadeaux : 230 € en décembre au lieu de 150 €_). The true figure, the engine unchanged; plan.md's example is amended.
- **Setup step 3, pots over the balance:** the list's last row carries the sentence, with no second visible one; _Continuer_ announces the account-named error. setup.md amended. A4's one-payment form: _Encore 1 paiement, jusqu’en mars 2028_ (09-content).
- **Question 7, Plan at 1 440 px:** the list pane is already 480 px there (`large:w-120`), the decided maximum: done. Question 15 (A4, S8) and 13 land in shared (7c H1).
- **R4's side effects:** Add, and every write a screen dates, default to the corrected today on both apps (7c); the offset kept across launches is accepted (seconds online). The static 500 page under the CSP is accepted.
- **Kept as specified:** the check-in's typed bank balance has nothing to discard on back (weekly-check-in.md); the rename-device dialog stays a dialog (a form, devices.md); the close's step 2 keeps its bottom padding (it matters at 200 % and on small phones); a band alone whose one line bears the group's name reads it twice (the names are the person's).
- **Backlog after v1:** the web's number-settles and cross-fade (P21; 06-motion marks them not built), an archived group's band (P20), `zod/mini` (F3-2), the kit's missing size tokens and the literal guard's gaps, Android's keyboard focus ring (P8), the € after a live display-size change (P7). The web's screen arrival is built in 7c, once per navigation, so a sync's new rows never replay it.
- **Shots, the greyscale check and the unjudged screens:** once, at the gate, on the gate's shots of both apps (no lane takes them in 7c).
- **Predictive back:** on at the ship once 7c has checked `/pair/words`, `/sync/upload` and `/sync/elsewhere`; `/migration` stays unchecked (one screen, once, on the same stack, and the owner has migrated).
- **The emulator in 7c:** one lane, mobile-finish, holds it for the wave; in 7b a lane lost its whole walk waiting for the lock.

- [x] Merge 7b (`505da573` core, `ce94a651` mobile-kit, `85b32bcc` mobile-plan, `2b2c0496` mobile-today, `a20433fd` web-screens, no conflict), `pnpm verify` in a clean worktree, the ledger, the lanes' questions settled above, the 7c lanes. _Outcome of wave 7b_.

## Lane core (wave 7b, added at the merge of 7a)

**Why:** wave 7a's lanes ran in parallel, so the rows they filed to each other (R5, R6 to sync; Y5 to resilience) were never seen, and the reviewers left nits in files no 7b screen lane owns. **Owns:** what resilience, sync, security and perf owned in 7a (see [Lanes and what they own](#lanes-and-what-they-own), with the leftover paths), except the screens' `.tsx` files. **Reads:** `states.md`, `docs/audits/2026-12-14-security.md`, the ledger rows named below, this plan's _Decided at the merge of 7a_.

### Task C1: a trusted today (R4, R5, R6)

- [ ] **Step 1:** tests first: a store whose device clock says 2030 while the relay's `Date` says today materializes no automatic entry after the corrected today, and `transaction.upsert`, `due.validate`, `transfer.done` refuse a date after it (the `it.fails` of `hostile.test.ts` become `it`); with no relay date known yet (Cloud Sync off, or before the first pull) the device clock stands, as today. The web's tombstone wipe uses the same corrected clock as the phone (R5). The phone controller ends in `failed` (listeners told) when `startWithKey` fails after closing the old store, and `setAside` leaves `opening` with a notification (R6); `switchKey` gets the same recovery as `wipeNow` (reviewer nit).
- [ ] **Step 2:** implement: `ctx.today` from the store's corrected clock (wall clock plus `clockOffsetMs` after the relay's `Date` check) on both apps. Commit `fix(store): a trusted today`.

### Task C2: words changed elsewhere (Y5)

- [ ] When Réglages › Synchronisation opens or the app comes back: `GET keys/envelope` and `forgetWordsThatDontOpen`, unless this device has its own words change pending; tests in the keys logic. The screens' re-read is mobile-today MT2 and web-screens WA2 (`useKeptPhrase`, `use-phrase`). Commit `fix(keys): old words stop showing Vérifiés`.

### Task C3: the reviewers' nits in 7a's files

- [ ] Security: a database error in `proxy.ts`'s session lookup is logged without its params; tests that throw a database error through sign-in's `serverError` and `refusedLegacyRequest`; `deploy/build-hash.sh` fails on an unreadable file (no `while` on a pipe's right) and lists the app-route icons; the audit's S18 row corrected (`_global-error`). Sync: `resealAsides`' kept branch tested; a `keyMissing` aside isn't resealed; `exportPlainWithUnsent`'s wiring into `bindLocalData` pinned; an `it.fails` for `useLoadedBundle`. Resilience: `node --test scripts/stress` runs in `scripts/verify.sh`; `strangers` sorted numerically; `settle()` waits until the outbox is empty, a write is `saved` only on a positive sign; the stress run removes the web device and session it inserts; `tapAround` never taps _Synchroniser mes appareils_ or _Verrouiller Pocket_; the close test at décembre's last moment (`2027-01-04T22:59:59.999Z`); the `plan.move` comment's figures. Commit per area.

### Task C4: the web's first unlock (F3)

- [ ] Perf: time the web's first unlock with the key derivation (a browser that doesn't remember the key, the 12 words typed), with a year; row F3-3 before → after. Commit `perf(web): the first unlock measured`.

## Lane web-screens (wave 7b)

**Owns:** see the table. **Reads:** 10-accessibility, 06-motion-haptics, pocket-controls; the owner's decisions (K1); the ledger rows filed to it; the audit's web screenshots as the starting point.

### Task WA1: a11y

- [ ] Every web screen (the app's and the account's: `/connexion`, `/unlock`, `/pair`, `/devices`, `/phrase`, the data-home screen, `/confidentialite`, `/compte/supprimer`) through the checklist: axe at zero (the E2E already fails on a violation; add the screens no spec visits), keyboard only through each flow (a Playwright spec per flow that never clicks), 200 % zoom and 320 px with no lost content, reduced motion, greyscale (planned vs real, overspend). The year grid as an ARIA grid (arrow keys, `aria-rowindex`); the QR screen's 12-word alternative reachable first by keyboard. Ledger rows `A<n>`; fix, test first. Commit `fix(web): accessibility findings`.

### Task WA2: polish and filed findings

- [ ] The owner's web decisions (question 1: 3, 4, 5, 7, 8, 9, 13, 14, 15, as answered); motion per 06-motion-haptics on every screen (dialogs, the dock under 600 px, screen arrival, data changing in place); the compact range line's _hors ligne_; the Phase 6 web nits; the screen fixes 7a filed (with their tests and measurements). E2E with `E2E_SHOTS=1` at 390 and 1 280 px, light and dark, of every screen. Commit `feat(web): polish` (one commit per decision).

## Lane mobile-kit (wave 7b)

**Owns:** see the table. **Reads:** as web-screens, plus the bars design (§ Dock) and round 2's dock and splash fixes.

### Task MK1: back handling and the kit's a11y

- [ ] Every screen's back (system back, the predictive back gesture on Android 17): sheets close, dialogs close, a draft asks before it is lost, Home exits. With `predictiveBackGestureEnabled: true` set in a local build (the orchestrator sets it in `app.config.ts` at the ship if this passes), the emulator run on every route (lock). The kit components announced like the native ones (role, state, label), 48 dp targets. Ledger rows; fixes. Commit `fix(mobile): back handling and kit accessibility`.

### Task MK2: polish of the kit

- [ ] The Phase 2 leftovers (raw literals in styles → tokens, a grep that fails the test if one comes back; the select menu's width; the Add icon in the arc; `Screen`'s scroll props); rows restack in place after a font-scale or display-size change (no relaunch), on the emulator from 100 % to 200 % and back; the dock's pill and label on the UI thread with no dropped frame (perf's measurement repeated); motion tokens on every kit component, reduced motion respected. Commit `feat(mobile): kit polish`.

## Lane mobile-today (wave 7b)

**Owns:** see the table.

### Task MT1: a11y

- [ ] TalkBack (emulator, lock) through Home, Activity, Add (both quick-add screens), the transaction, the close's three steps, Ahead, the check-in, _Réglages_ (with the update dialog: the download's percent read once per 10 %, not every step), subscriptions, sign-in, the phrase grid (each word with its number), pairing (the 12-word alternative announced on the scanner), _Appareils_, the data-home screen, the lock, the restore and revoked screens; 200 % with no clipped amount; Accessibility Scanner clean; dark and high contrast. Ledger rows; fix, test first. Commit `fix(mobile): accessibility, today's screens`.

### Task MT2: polish and filed findings

- [ ] The owner's Android decisions on these screens (question 1: 2, 11, 15, 16, as answered; the sign-out dialog as decided); old words shown _Vérifiés_ and the first-sync progress after _J’ai mes 12 mots_ (screens, on Y1's state); the mobile-settings nits; Home rendering once per sync (perf's measurement repeated); Add's typed amount, an open sheet and Activity's scroll untouched by a sync (component tests filed by Y2); motion per 06-motion-haptics. Emulator shots light and dark, 100 % and 200 %. Commit `feat(mobile): polish, today's screens`.

## Lane mobile-plan (wave 7b)

**Owns:** see the table.

### Task MP1: a11y

- [ ] TalkBack through Plan (receipt, bands, the line editor, the override sheet, _Changer_ (Genre)'s focus on the emulator, not only unit-tested), setup's six steps, Comptes, the pot and loan details, instalment and set-aside, _Corriger le solde_ at 200 %; the 3-second test's unjudged screens shot (P14, P16, P17, the pot and loan details). Commit `fix(mobile): accessibility, plan and accounts`.

### Task MP2: polish and filed findings

- [ ] The owner's decisions on these screens (question 1: 6, 8, 9, 10, 12, 13, 14, 15, as answered); the audit's follow-ups (`RadioGroup`'s U+202F, the set-aside €, Épargne's divider, an archived group's band); motion. Emulator shots. Commit `feat(mobile): polish, plan and accounts`.

---

## Lane shared (wave 7c, added at the merge of 7b)

**Owns:** `packages/shared/src/ui/**`, `packages/shared/src/views/checkin.ts`, `apps/web/src/proxy.ts` (the CSP's hosts), `apps/mobile/src/ui/close/close-model.ts` and `apps/mobile/src/ui/accounts/comptes-model.ts` (what moves into shared), and in both apps only the test and E2E expectations that pin the strings this lane changes. Every engine, golden and crypto test unchanged.

### Task H1: the owner's wording (Q6, S8, A4, Q13, item 14, question 2)

- [ ] **Step 1:** test first in `packages/shared/src/ui`: a pot's target reads _objectif {mois}_ everywhere, set-aside included, spoken _objectif 350 euros en juillet_ (Q6); an account's meta leaves out the type when it equals the name, the spoken label keeps it (S8); a loan's count line reads _Encore {n} paiements, jusqu’en {mois année}_ (_Encore 1 paiement, …_), its meta only _216 € par mois_, spoken _…, 216 euros par mois, encore 15 paiements, jusqu’en mars 2028._ (A4; _Remboursé_ unchanged); _à partir de_ only for a start month still to come, in the editor's summary too (Q13); _Les poches dépassent le solde de {montant}._ in `ACCOUNTS_COPY` with its spoken form in words (item 14; Android's local copy goes); `closeEquation` drops zero terms and leaves them out of `spoken` (question 2; Android's local filter goes, the web uses it).
- [ ] **Step 2:** both apps' expectations follow; `check.sh` all and the web E2E specs that read these strings. Commit `fix(shared): the owner's wording for pots, accounts, loans and start months`.

### Task H2: S6's leftovers, F1-2's banner

- [ ] The CSP drops `fonts.googleapis.com` and `fonts.gstatic.com` (the subset is self-hosted, `security.spec.ts` updated); `checkInBannerOf` passes `setupDay` (check, test if missing).

## Lane web-finish (wave 7c, added at the merge of 7b)

**Owns:** what web-screens owned in 7b. Reads the ledger rows filed to web-finish.

### Task WF1: keyboard-only flows (WS-A7)

- [ ] A Playwright spec per flow that never clicks: Plan's line editor (save, then move), the close's steps to _Clôturer_, Réglages (start day, export), Comptes (an account, a pot, _Corriger le solde_), Activity (search, a row, its sheet). `plan-rollover.spec.ts` reads the band before the override (510 €) as well as after.

### Task WF2: the rest filed to the web

- [ ] Y5: `useWordsCheck(device.pocketId)` in `keys/sync-section.tsx`; `usePhrase`'s `check` wired or removed. R4: Add's default date, and any date a screen defaults, from the corrected today C1 computes. Screen arrival (`.pocket-arrive`) on the app's screens, once per navigation. Setup's pots over the balance use the shared sentence. P19: the set-aside field's € on its baseline (look, fix if low).

## Lane mobile-finish (wave 7c, added at the merge of 7b)

**Owns:** what mobile-kit, mobile-today and mobile-plan owned in 7b, except the two files shared owns; `packages/shared/src/views/index.ts` for one export. **Holds the emulator lock for the whole wave** (code first, then the walk).

### Task MF1: code, test first

- [ ] Y5: `useKeptPhrase` re-reads on `subscribeKeptWords`; a test for AppState `active` and `lastSyncedAt`. R4: Add's default date and the writes that clamp to `deviceToday()` (`TransactionScreen.tsx:274` and the others) use the corrected today. C-4: `forgetWordsChangedElsewhere` forgets only the words it tested. `/pair/words` asks before dropping typed words. MP-P3: `SwipeRow`'s hidden panel out of TalkBack, the month menu's chosen month selected, one stop per field (label, amount, €), `RadioGroup`'s U+202F, the set-aside € on its baseline. MP-P4: `PotsStep`'s over-balance row a live region; the weekly strip clamps at 0 as the engine does. R2: a component test that a double tap on a form sheet's button moves once. `TypedConfirmSheet`'s action. `font-scale.js` nudges only on font or density changes. `live-render.ts` and its `.d.ts` into `src/test/`. `inReadScope` exported, LineActivity's builders in one scope. The archived pot row's balance layout.

### Task MF2: the emulator walk

- [ ] MT-A1's screens: TalkBack (read from the tree when adb can't step it, as mobile-plan did), Accessibility Scanner, 200 %, dark and high contrast. Setup's six steps under TalkBack on a fresh account (MP-A3). MT-P1: a motion pass against 06-motion-haptics, Home's renders per sync again, the typed-confirm sheets at 100 % and 200 %, light and dark. Back on `/pair/words`, `/sync/upload` and `/sync/elsewhere` (the web as the second device). Sync off's step 1 on a world with server data. MF1's fixes seen on the device.

## Findings ledger

Filled by the orchestrator at each merge from the lanes' reports. Columns: id, pass, where, what, severity (`important` / `minor`), status (`fixed <sha>` / `filed → <lane> <task>` / `owner` / `accepted`), measurement before → after where there is one.

| Id           | Pass       | Where                                                                    | What                                                                                                                                                                                                                                                                                                                                    | Severity          | Status                                                                                 |
| ------------ | ---------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------------------------------------- |
| S0           | security   | `apps/web/src/server/legacy/read-only.ts`                                | Legacy domain reads answer without a session (kick-off, point 2)                                                                                                                                                                                                                                                                        | important         | fixed 123a8a34 (deploy waits for the owner's push to `main`)                           |
| K2-1         | sync       | expo-sqlite 58.0.19, `SQLAction`                                         | R8 warns four Expo enums don't implement `Enumerable`                                                                                                                                                                                                                                                                                   | important         | accepted: every store path works on a release build (Y6); watched at the gate          |
| R1           | resilience | `shared/src/export`                                                      | CSV cells starting with `=`, `+`, `-`, `@`, tab or CR weren't neutralised                                                                                                                                                                                                                                                               | important         | fixed e65efc36                                                                         |
| R2           | resilience | `commands` `plan.move`                                                   | No key: the same move twice moves twice (every create is idempotent by its client id, checked)                                                                                                                                                                                                                                          | important         | accepted (decided at the merge); busy guard: web 81de35b4, Android 0e1b236b (press-once); the component test → mobile-finish MF1 |
| R3           | resilience | `*.archive`, delete/restore, `month.reopen`                              | Run twice, they stamp `updatedAt` again: one extra outbox row, never a duplicate                                                                                                                                                                                                                                                        | minor             | accepted                                                                               |
| R4           | resilience | `commands`, `ctx.today`                                                  | A clock set to 2030 materializes automatic entries and accepts dated writes up to 2030; they stay once the clock is back                                                                                                                                                                                                                | important         | fixed c1e9a509; Add's default date → web-finish WF2, mobile-finish MF1 |
| R5           | resilience | `apps/web/src/local/tabs.ts`, `sync.ts`                                  | The web's tombstone wipe trusts the browser's raw date                                                                                                                                                                                                                                                                                  | important         | fixed c1e9a509 |
| R6           | resilience | `apps/mobile/src/data/local-store/controller.ts`                         | A failed `startWithKey` leaves `ready` on a closed store; `setAside` leaves `opening` silently                                                                                                                                                                                                                                          | minor             | fixed c1e9a509 |
| R7           | resilience | `apps/mobile/src/safety/lock-model.ts`                                   | Time away on the wall clock: setting it back skips the lock                                                                                                                                                                                                                                                                             | minor             | accepted (backlog)                                                                     |
| R8           | resilience | `apps/mobile/src/ui/add`                                                 | Before setup, every Add save refused with _La requête est invalide._                                                                                                                                                                                                                                                                    | minor             | fixed 5f14a1fd |
| R9           | resilience | `scripts/stress`                                                         | The full run needs the gate's prerequisites (a reachable server, the phone signed in with setup done, the words)                                                                                                                                                                                                                        | minor             | gate                                                                                   |
| R12          | resilience | `scripts/stress`                                                         | The comparison read too little and rounded to the euro                                                                                                                                                                                                                                                                                  | important         | fixed 9495b20f                                                                         |
| Y1           | sync       | Android aside export                                                     | A stopped aside's unsent changes counted but not exportable                                                                                                                                                                                                                                                                             | important         | fixed 2092d53b                                                                         |
| Y1a          | sync       | `controller.ts`, `keys/services.ts`                                      | A key move (rotation, handover) went through the sign-out's wipe and dropped a stopped copy's unsent changes                                                                                                                                                                                                                            | important         | fixed 656ae145, 5ebbbeca                                                               |
| Y2           | sync       | `apps/web/src/local`                                                     | Every sync status change re-rendered every screen under the gate                                                                                                                                                                                                                                                                        | important         | fixed 437c82af                                                                         |
| Y3           | sync       | web screens on `useStore()`                                              | Screens reading the whole store re-render on each status change (list in sync's report: `local-data.tsx`, `pending-badge-feed.tsx`, `gate.tsx`, `settings-screen.tsx`, `export-section.tsx`, `months-store.tsx`, `activity-screen.tsx`, `account-section.tsx`, `data-home.tsx`, `devices-section.tsx`, `turn-off.tsx`, `keys/gate.tsx`) | important         | fixed 70aa3e00, 5dafc7d7, e5ec15dd |
| Y4           | sync       | Android _J’ai mes 12 mots_                                               | The screen goes straight to Home instead of the first-sync progress                                                                                                                                                                                                                                                                     | minor             | fixed 7feec971 |
| Y5           | sync       | keys logic, both apps                                                    | Old words show _Vérifiés_ after a change elsewhere                                                                                                                                                                                                                                                                                      | minor             | fixed 61a5b999 (logic), c40d5d47, db04c956 (screens); the wiring to C2's listeners → web-finish WF2, mobile-finish MF1 |
| Y7           | sync       | Android Home                                                             | Built once per pulled page during a long pull                                                                                                                                                                                                                                                                                           | minor             | accepted                                                                               |
| Y8           | sync       | SDK 58 release manifest                                                  | Release builds refuse cleartext HTTP                                                                                                                                                                                                                                                                                                    | info              | accepted (decided at the merge)                                                        |
| Y9           | sync       | emulator                                                                 | `adb emu network` no longer throttles Wi-Fi                                                                                                                                                                                                                                                                                             | minor             | fixed 5ebbbeca (`scripts/stress/slow-proxy.cjs`)                                       |
| Y10          | sync       | waits                                                                    | Saves 5–20 ms on both apps, never on the network; close and reopen sync first (4–6 s on the slow link); first sync of a year 37 s at 50 KB/s                                                                                                                                                                                            | info              | accepted                                                                               |
| Y11          | sync       | screens                                                                  | A sync keeps Add's typed amount, an open sheet or line editor, Activity's scroll: screen tests to write                                                                                                                                                                                                                                 | minor             | fixed: tests 948d89d2, 2d4e1fd3 (web), fb8232d4, eae7bdcf, 42e200a3, 0a95e8cd (Android) |
| S1–S3        | security   | `server/**`                                                              | Errors logged whole (SQL and params); legacy `POST sync` reopening after off/on; no warning without the read-only switch                                                                                                                                                                                                                | minor             | fixed (squash dabd8f46)                                                                |
| S4           | security   | `proxy.ts`, `next.config.ts`                                             | No CSP, HSTS, `frame-ancestors`, `nosniff`                                                                                                                                                                                                                                                                                              | important         | fixed (dabd8f46)                                                                       |
| S5           | security   | `app/compte/supprimer/page.tsx`                                          | Fully static, so the CSP blocks its scripts                                                                                                                                                                                                                                                                                             | minor             | fixed 2e2eca39 |
| S6           | security   | `ui/system/icon-names.ts`                                                | Material Symbols from Google Fonts on every page                                                                                                                                                                                                                                                                                        | minor             | fixed e1052b4d; the CSP's Google Fonts hosts → shared H2 |
| S7, S15–S17  | security   | various                                                                  | Google's profile picture; `style-src 'unsafe-inline'`; Next's per-build keys; the deploy user's `docker` group                                                                                                                                                                                                                          | minor             | accepted                                                                               |
| S8, S10, S11 | security   | `deploy.sh`, `crypto`                                                    | Build hash published; `encodeHandover`'s roster validated; `sealFile`'s epoch tested                                                                                                                                                                                                                                                    | minor             | fixed (dabd8f46)                                                                       |
| S9           | security   | `apps/mobile/src/app/+native-intent.tsx`                                 | `pocket://sync/upload` turns Cloud Sync on and uploads with no tap; `pocket://migration` runs the migration                                                                                                                                                                                                                             | important         | fixed f75067a6 (48 route tests; checked on a release APK) |
| S12          | security   | `backup.sh`, `/opt/pocket-backups`                                       | Dumps readable by the box's other accounts                                                                                                                                                                                                                                                                                              | important         | fixed in the script (dabd8f46); the existing dumps: owner                              |
| S13, S14     | security   | VPS                                                                      | SSH and other projects' services to harden (details withheld from the repo)                                                                                                                                                                                                                                                             | important / minor | owner                                                                                  |
| S18          | security   | `app/not-found.tsx`                                                      | The not-found page ran without the nonce                                                                                                                                                                                                                                                                                                | minor             | fixed 601a854d                                                                         |
| F1-1         | perf       | `engine/checkin.ts`, `views/checkin.ts`                                  | Check-in edge weeks: a Monday opening a month; setup's Monday                                                                                                                                                                                                                                                                           | minor             | fixed d7f5d78f, 89101263                                                               |
| F1-2         | perf       | check-in callers                                                         | `checkInWeek` needs `setupDay` from `checkin-model.ts` (mobile) and `checkin-view.ts` (web)                                                                                                                                                                                                                                             | minor             | fixed 81354b90, d36c980c; the shared banner checked → shared H2 |
| F2-1, F2-2   | perf       | shared bundles                                                           | Home 6 605 → 69 ms on the emulator with 10 000 records (Plan 5 730 → 65, Activity 5 478 → 61, Close 6 231 → 87, Ahead 1 488 → 82); Node five years: Home 15 247 → 16.8 ms                                                                                                                                                               | important         | fixed (9be3c970)                                                                       |
| F2-3         | perf       | Activity search                                                          | 398 → 71 ms                                                                                                                                                                                                                                                                                                                             | minor             | fixed a288edf5                                                                         |
| F2-4         | perf       | store open, 10 000 records                                               | 167 ms with the snapshot (budget 150 on the emulator, 300 on a phone); 790 ms replaying the journal                                                                                                                                                                                                                                     | minor             | accepted until the gate (owner's phone)                                                |
| F2-5         | perf       | cold start                                                               | 203 ms to first frame; 151 MB PSS open, 182 MB after the tab switches                                                                                                                                                                                                                                                                   | info              | accepted                                                                               |
| F2-6         | perf       | tab switches                                                             | 2.3–3.3 % janky, p99 21–40 ms on an empty budget; a year not measured (no seed door on release)                                                                                                                                                                                                                                         | minor             | gate                                                                                   |
| F2-7         | perf       | Home's renders per sync                                                  | Once per changing page; none for an empty sync (code read)                                                                                                                                                                                                                                                                              | info              | accepted                                                                               |
| F2-8         | perf       | `HomeScreen.tsx:425`, `LineActivityScreen.tsx:121`, `ahead-model.ts:348` | `monthInputFor` in render, outside a read scope: 55 ms each with 10 000 records                                                                                                                                                                                                                                                         | minor             | fixed d36c980c, eae7bdcf (`MoveSheetHost`); LineActivity in one read scope → mobile-finish MF1 |
| F3-1         | perf       | web first open                                                           | Mobile 4× CPU: Home 2 108–3 731 → 1 186 ms, first sync → 957 ms; CLS 0                                                                                                                                                                                                                                                                  | important         | fixed by the shared fixes                                                              |
| F3-2         | perf       | web bundles                                                              | 460–534 kB of JavaScript per route                                                                                                                                                                                                                                                                                                      | minor             | accepted (backlog: `zod/mini` or zod out of client paths; main chunk 134 kB gzip, first open 1.2 s on mobile CPU) |
| F3-3         | perf       | web first unlock                                                         | Measured with a remembered key only                                                                                                                                                                                                                                                                                                     | minor             | fixed 850aec6a: measured, nothing to fix (store 59–80 ms, Home 410 ms desktop, 991–1 012 ms mobile 4× CPU) |
| C-1 | core | `_global-error` → `pages/500.html` | The static 500 page runs without its scripts under the CSP; an error page, no data | minor | accepted | |
| C-2 | core | the clock offset | Kept across launches: a clock put back after one sync at 2030 refuses dated writes until the next sync (seconds online) | minor | accepted | |
| C-3 | core | `TransactionScreen.tsx:274` and other Android writes | Still clamp to `deviceToday()`; Add on both apps defaults to the device's date, so a 2030 phone gets a refusal, not a corrected default | minor | filed → web-finish WF2, mobile-finish MF1 | |
| C-4 | core | `words-change.ts` | `forgetWordsChangedElsewhere` checks the pending change before its GET, then forgets whatever is kept | minor | filed → mobile-finish MF1 | |
| MK-A1 | mobile-kit | back handling, predictive back on | Every route reached passes (close, check-in, Add, setup, phrase, pairing, devices, sync off); not reached: `/sync/elsewhere`, `/sync/upload`, `/migration` | important | filed → mobile-finish MF2 (the first two); `/migration` accepted unchecked | |
| MK-P1 | mobile-kit | `/pair/words` | Back with words typed drops up to 12 words without asking | minor | filed → mobile-finish MF1 | |
| MK-P3–P6 | mobile-kit | kit, `Screen`, font and display size | `+` in the arc; scroll props; offset on remount; text not re-laid out after a font change; the app restarted on a display-size change | important | fixed 0f22bbad, e16bd286, c6eb1a2b | |
| MK-P7, P8 | mobile-kit | `AmountField`, `PressBase` | € off the baseline after a live display-size change; Android's grey focus rectangle out of touch mode | minor | accepted (backlog) | |
| MK-P9 | mobile-kit | dock | 4.01 % janky frames on the emulator under load (perf's 2.26 %) | minor | gate (owner's phone) | |
| MK-P10 | mobile-kit | `theme.ts`, `kit-literals.test.ts` | Eleven size tokens missing for the kit's last raw numbers; the guard misses JSX numeric props | minor | accepted (backlog) | |
| MK-P11 | mobile-kit | `plugins/font-scale.js` | The 1 px nudge runs on every configuration change, not only font and density | minor | filed → mobile-finish MF1 | |
| MT-A1 | mobile-today | Activity, Add, transaction, Ahead, subscriptions, sign-in, pairing, Appareils, data-home, lock, restore, revoked | No TalkBack, Accessibility Scanner, 200 % or high-contrast pass (the lock was held); Scanner and high contrast also on Home, close, check-in, Réglages, phrase | important | filed → mobile-finish MF2 | |
| MT-P1 | mobile-today | motion, Home renders per sync, typed-confirm sheets | No motion pass, no new renders-per-sync figure (with `MoveSheetHost`), no shots of the sheets | minor | filed → mobile-finish MF2 | |
| MT-P2 | mobile-today | close, Q2 / Q11; item 16; MT1 labels | Zero terms hidden, result first; typed confirmations as form sheets; the download percent and the check-in's figures spoken once | minor | fixed 58316161, 4d3a5638, c0ef3d81, eb0a38fb | |
| MP-A1 | mobile-plan | override strip (Q9), both apps | _Au lieu de_ against the month's plan; then the typed amount plus the carry (230 €) | minor | fixed 0e1b236b, 05772bd0; web 473a6e82, 0552406a; plan.md amended | |
| MP-A2 | mobile-plan | Comptes | TalkBack read _Prêts_ before _Créer une poche_ (1 px overlap) | minor | fixed 02b89127 | |
| MP-A3 | mobile-plan | setup's six steps | Not walked under TalkBack (the emulator's account had finished setup) | important | filed → mobile-finish MF2 | |
| MP-P1 | mobile-plan | `packages/shared/src/ui` (Q6, S8, A4, Q13) | The owner's wording waits on shared: _prélevé en juillet_, _Espèces / Espèces_, _33 paiements sur 48_, _à partir de juillet_ in décembre | important | filed → shared H1 | |
| MP-P2 | mobile-plan | Q8, Q10, Q12, Q14, Y11 | Band alone; receipt from 150 %; account outweighs pots; pots over the balance in a sentence; the group sheet under a sync | minor | fixed 6c47ee88, acda449c, bc0fff9c, a50c0dd3, 0a95e8cd | |
| MP-P3 | mobile-plan | `SwipeRow`, month menu, fields, `RadioGroup`, set-aside `AmountField` | A stray _Ignorer_ for TalkBack; the chosen month not marked; _Montant_ and _€_ as extra stops; U+202F not widened; € below the baseline | minor | filed → mobile-finish MF1 | |
| MP-P4 | mobile-plan | `PotsStep`, `comptes-model.ts`, weekly override strip | Over-balance row: no live region, spoken with € and NNBSP; the weekly strip skips the engine's clamp at 0 | minor | filed → mobile-finish MF1 (live region, clamp), shared H1 (spoken) | |
| WS-A1–A6 | web-screens | year grid, pairing order, axe at 320 px, keyboard-only Add and override | Row and column indexes; words first; every route at 400 % reflow; two keyboard-only flows | minor | fixed a1128cd0, b21f0974, 29e0e794, 2d4e1fd3 | |
| WS-A7 | web-screens | Plan's line editor and move, the close, Réglages, Comptes, Activity | No keyboard-only spec yet | important | filed → web-finish WF1 | |
| WS-A8, A9 | web-screens | greyscale; the screens the 3-second test couldn't judge | Not done | minor | gate (on the gate's shots) | |
| WS-P1 | web-screens | Q3, Q4, Q5, Q7, Q8, item 14, range line, check-in and Réglages nits | As decided | minor | fixed 990be007, 367197a3, 0f1dd952, 4dac3ea7, 360619be, d5a3ee7f, bf27bddf, d4b436a7 | |
| WS-P2 | web-screens | screen arrival | `.pocket-arrive` on three components only; a sync's new rows must not replay it | minor | filed → web-finish WF2 (once per navigation) | |
| WS-P3 | web-screens | P19, P20, P21 | € low in the set-aside field (Android finding); an archived group's band; number-settles and cross-fade | minor | P19 → web-finish WF2; P20, P21 accepted (backlog) | |

---

## Gate

- [ ] `pnpm verify --docker` green in a clean worktree at the gate commit.
- [ ] The stress run (Task R3's script, 30 minutes on the emulator with the synthetic year, release build): no lost and no doubled write, the web's figures equal to the cent.
- [ ] The slow-network run (Task Y3's scenario) and the convergence of the emulator and the web writing at once.
- [ ] **On the owner's phone** (release APK through the in-app update): cold start with their data and a 10 000-record bench store (≤ 300 ms store open), a tab switch with the frame monitor, the app lock over an open sheet and its prompt on return, the back gesture.
- [ ] Screenshots of every screen on both apps (light and dark, 390 and 1 280 px on the web, 100 % and 200 % on Android), shown to the owner; a subagent re-runs the audit's 3-second test against the audit round's shots and returns fixed / partly / not per finding.
- [ ] The ledger: no `important` row left `filed`; every `owner` row answered.
- [ ] The definition of done ([04-v1-scope](../../spec/04-v1-scope.md#definition-of-done-for-v1)), ticked by the owner, item by item; item 4 (a real close on the phone) as the calendar allows (décembre closes on 4 janvier 2027).

## Ship (on the owner's word)

- [ ] `app.config.ts`: `versionName` 1.0.0; `predictiveBackGestureEnabled: true` if MK1 passed. `pnpm verify --docker` on the merge commit.
- [ ] Push `phase-7`; `main` fast-forwarded and pushed.
- [ ] Production: row counts and a standalone backup over SSH; `deploy/deploy.sh` (its own backup); `/api/health` reports the commit; the build hash published; the smoke test: `/connexion`, `/confidentialite`, anonymous `GET` of a domain route → 401, the security headers present, `/api/app/release`.
- [ ] `deploy/publish-apk.sh`: the APK signed with Pocket's key, the release record and the served file's SHA-256 equal; the owner's phone takes it through the in-app update.
- [ ] _Shipped_ below; the roadmap's Phase 7 card gets its _Shipped_ line, the backlog any `owner` row moved to later.

## Outcome

### Outcome of wave K (15 December)

`123a8a34` the legacy reads need the owner's session (verify `--docker` green; the deploy waits for the owner's push to `main`); `2e5691ea` the Expo and Next patches (verify `--docker` green, a dev build on the emulator, crypto self-test 28/28); `019f1535` the owner's decisions in the design docs. Production on 15 December: the owner's phone signed in, migrated and uploaded (39 records); the web not paired yet.

### Outcome of wave 7a (15 December)

Four lanes, one fix round each, 16 agents, about 81 minutes. Merged: perf `9be3c970`, resilience `f7a0d9d0`, sync `bfa01e66`, security squashed `dabd8f46`; then `5ebbbeca` (Y1a's call site, the slow proxy, `states.md` linked) and `eabd8069` (`states.md` on the creates' ids). The headline: the shared bundles grew with months × rows; with 10 000 records Home's data took 6.6 s on the emulator and now takes 69 ms, every figure unchanged. The web now has a CSP with nonces, HSTS and the others, a published build hash, and errors that never log SQL or its params. `states.md` tables every machine; the hostile cases are tests; the stress run is ready for the gate. Left: the ledger's `filed` rows go to wave 7b (with the new lane _core_), the `owner` rows go to the owner in one message.

### Outcome of wave 7b (15 December)

Five lanes, one fix round each, 18 agents, about 127 minutes. Merged without a conflict: core `505da573`, mobile-kit `ce94a651`, mobile-plan `85b32bcc`, mobile-today `2b2c0496`, web-screens `a20433fd`; `pnpm verify` green on `a20433fd` in a clean worktree (E2E 173 passed, 1 skipped). Done: a phone set to 2030 can no longer log or accept a write past the relay's today (R4–R6); old words stop showing _Vérifiés_ (Y5's logic); no `pocket://` link writes without a tap (S9, a release APK checked); the web's screens re-render on a sync only where a value changed (Y3), its icon font is self-hosted and `/compte/supprimer` works under the CSP (S5, S6); the owner's layout decisions on both apps (Q2–Q5, Q7–Q12, item 14, item 16); back handling checked on the emulator with predictive back on; a font or display-size change no longer restarts the app or leaves text at its old size; the web's first unlock measured (Home in 410 ms, 1 s on a slowed phone profile: nothing to fix). Two lanes finished; three left work the plan still asks for: the shared wording the owner decided (Q6, S8, A4, Q13: only the orchestrator could change `packages/shared/src/ui`), keyboard-only specs for five web flows, and an emulator pass mobile-today never got (the lock was held for its whole wait). Those, and the small rows the lanes filed to each other, are wave 7c's three lanes.

