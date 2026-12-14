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
| 7b   | web-screens, mobile-kit, mobile-today, mobile-plan                                           | 7a merged and the between-waves step (the ledger's `filed` rows assigned) |
| Gate | orchestrator: verify, the stress and slow-network runs, the owner's phone, the 3-second test | 7b merged                                                                 |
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

- [ ] Merge 7a, `pnpm verify` in a clean worktree, graph update. The ledger: every lane's rows copied in, each `filed` row given a 7b lane and a task, every `owner` row put to the owner in one message. Link `states.md` from patterns.md. Create the 7b lanes. _Outcome of wave 7a_.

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

## Findings ledger

Filled by the orchestrator at each merge from the lanes' reports. Columns: id, pass, where, what, severity (`important` / `minor`), status (`fixed <sha>` / `filed → <lane> <task>` / `owner` / `accepted`), measurement before → after where there is one.

| Id   | Pass     | Where                                     | What                                                                                                                                                                                                                             | Severity  | Status                                                       |
| ---- | -------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------ |
| S0   | security | `apps/web/src/server/legacy/read-only.ts` | Legacy domain reads answer without a session (kick-off, point 2)                                                                                                                                                                 | important | fixed 123a8a34 (deploy waits for the owner's push to `main`) |
| K2-1 | sync     | expo-sqlite 58.0.19, `SQLAction`          | Dev build logs `SQLAction does not implement …Enumerable`: R8 may break it or send entry names in a release build. Check the store opens, writes and reads on the first release build (Y3), before any other release measurement | important | filed → sync Y3                                              |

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

_(written after each wave)_
