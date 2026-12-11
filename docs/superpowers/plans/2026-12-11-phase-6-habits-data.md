# Phase 6: Habits and data (M6) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** v1 is feature-complete. Android reminds the owner to log, to do the weekly check-in and to close the month (local notifications, two channels, a permission flow that never asks at first launch, deep links). Both apps have the weekly check-in (_Le point de la semaine_) with Home's banner. Both apps export everything (JSON, and a zip of French-spreadsheet CSVs). Both apps have _Réglages_ (start day, default account, reminders on Android, _Mes données_, the version footer) and every archived list with _Désarchiver_. The Android app notices a newer APK and installs it from inside the app, after checking its SHA-256.

**Architecture:** the check-in's figures come from one pure engine function (`weekReview`), used by the server's `GET check-in` and by the phone offline from its cache, like every figure since Phase 3. A week's check-in being done is stored on the server (a new `check_ins` table) and queued from the phone (a new sync kind), so Home's banner agrees on both apps. Reminders stay in the `settings` row (they also time the banner on the web) and are queued from the phone too. Notifications are local, scheduled by a pure scheduler in `apps/mobile/src/notifications/` that the data layer calls after each sync and each save. Export is two server routes that read every table in one snapshot. The APK update reads a small release record published next to the APK and served by a typed route; the phone downloads, hashes and hands the file to the system installer.

**Tech Stack:** as Phase 5, plus (Task K3, orchestrator only): `expo-notifications`, `expo-file-system`, `expo-intent-launcher`, `expo-application` on Android (with `npx expo install`); `fflate` on the web (the zip). A native change: a new dev build for the emulator and a new APK.

---

## What this phase takes from earlier ones

- **`main` is at `3f8ad52`**, which production runs as `2d0528f` plus docs only: Phase 5 (`670cf0f`), round 2 (`46ef441`), its gaps (`2d0528f`), the audit's first quick fixes (`40399a0`, code: S5, S2, C6, P15's first half) and the audit's decided spec changes in `docs/design/` (`b29e5b6`, `29b7c12`, `0b582b7`, merged as `3f8ad52`). `phase-6` is cut from it. The audit session's branch `claude/blissful-shannon-edcb93` is already in `main`, so the design docs the lanes read are the updated ones. Before wave 6a the orchestrator merges `main` again, in case more landed.
- **Phase 0** froze this phase's contracts: `weekReview(input, week, today)` (stub, 6 `it.todo`s in `checkin.test.ts`), `weekReviewSchema`, the routes `checkIn` (`GET /api/check-in?week=`), `exportJson`, `exportZip` in `apiRoutes`, `exportJsonSchema` (every table but the ones this phase adds), `settings.reminders` with its defaults (daily 20:30, weekly Sunday 19:00, close on), and `POST settings/start-day` (engine `changeStartDay`, server `setStartDay`, both built in Phase 1 and hardened in 2c).
- **Phase 1–2** built the start-day route and its transition month (hardening E1); setup step 1 uses it. The web `/settings` page is still the placeholder (_Cet écran arrive bientôt_); Android has no settings route and no entry to one (the bars plan put _Réglages_ in Accueil's header, for this phase's lane).
- **Phase 3** left `bannerFor({ syncFailed, monthToClose, checkIn, pendingTransfers })` with `checkIn: { spent } | null`, always null today on both apps (`home-model.ts`, `home-banner.tsx`).
- **Phase 4** hands on: the check-in's balance step opens the correct-balance sheet (_C’est le même solde_ = `POST accounts/[id]/correct` with the same balance, which sets `checkedOn`, _Vérifié le_). That route is online only on Android (no sync kind).
- **Phase 5** hands on: the close reminder opens `/close/[month]`; the check-in's note _[Mois] modifié après clôture : [montant] reportés sur [mois]._ reads the `lateChange` carried entries; the export carries `month_closes` (with `effects`) and `carried_entries`; the start-day change must keep `closeFirst` and the first month (`rules[0].fromMonth`) right. **Carried:** an operation moved out of a closed month stays in _Ajoutée après clôture_ only until its edit syncs (the server keeps no record that it left).
- **The owner round** hands on: the check-in's _Hors plan à ranger_ rows are titled by `rowName`, and assigning a line keeps the expense's name and emoji; the CSV export adds `week_day`, `name` and `emoji` columns; the reminder day select can reuse `WEEK_DAY_OPTIONS`' names.
- **Round 2 and its gaps** hand on: the overspend look (ink hatch, `+8 €` tag, _8 € de plus cette semaine_) is what the check-in's weekly line over its week shows (weekly-check-in.md § States already says so); every layout spring goes through `springLayout`; rows stack from 130 % font.
- **Already built, so not rebuilt here:** _Lignes archivées_ on the web (Plan's overflow, `?archived=1`) and _Comptes archivés_ on both apps, each with _Désarchiver_. What's missing: _Lignes archivées_ on Android (`/plan/archived`, plan.md § Routes) and any list of archived pots (see Open questions, point 1).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 5 plan's constraints](2026-12-10-phase-5-close-ahead.md#global-constraints) applies. In particular, for this phase:

- Integer cents everywhere, the export included: JSON amounts are cents; CSV cells are formatted from cents by one helper in the export service (decimal comma, no thousands separator, no currency sign, a plain `-` for negatives; Task X2), never through a float.
- Dates are civil dates in `Europe/Paris`; weeks run Monday to Sunday. A notification time (`20:30`) is Paris wall time: a phone set to another time zone still fires at 20:30 Paris (the owner lives there; it is what the banner uses on the web too). Midnight and the week's end are evaluated in Paris.
- Tokens only; UI copy only from 09-content with French typography; a missing string is a contract change request. Text both apps show (the check-in's wording, which week to review, the banner's timing, the notifications' text, the update's states) comes from new `packages/shared/src/ui/` modules owned by lane engine-checkin (check-in, notifications) and apk-update (update).
- Don't edit `package.json`, `pnpm-lock.yaml`, `apps/mobile/app.json`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/shared/src/fixtures/**`, `packages/tokens/**` (orchestrator). `packages/shared/src/ui/**` is orchestrator-owned except the files a lane owns.
- No notification, deep link or update ever writes data without the person's tap (Phase 7 security-pass checks it). A deep link only opens a screen.
- Lane ends green: `scripts/swarm/check.sh` (lint, typecheck, its package's tests; `scripts/swarm/test-db.sh up` first for integration tests); web lanes also the E2E specs they touch, with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to `/private/tmp/pocket-shots/p6-<lane>/`, `rmdir` when done.

## Review Focus

1. **Which week, and when the banner shows.** Sunday 19:04 (before the reminder) → no banner; 19:05 → the banner for the week ending today; Monday 23:59 → still last week's, if not done; Tuesday 00:00 → gone, and a check-in opened then reviews the current week so far; done on the web → gone on the phone after its next sync, and the other way round offline (queued). A week straddling two budget months (Monday 28 December → Sunday 3 January with the month starting the 5th, and the start day changed mid-year). Tests: Tasks E1, E2, A1.
2. **The check-in's figures to the cent**, online and offline: the design's example week (189,00 €, Courses 34,50 € sur 35 €, Pharmacie 7,40 € and Boulangerie 4,20 €, Netflix 13,49 € and Prêt étudiant 95 € next week, 1 395,16 €, 765,75 € and 33,29 € par jour); the phone's figures equal the server's `GET check-in` on the seed. Tests: Tasks E1, D1.
3. **Reminders that tell the truth.** Today's _Rappel du soir_ is cancelled by a log on this phone and by one synced from the web; the weekly text matches the figures at the last sync or save; the close reminder is cancelled when the month is closed (from the web too); a time changed in _Réglages_ reschedules at once; nothing fires before the permission is granted; nothing is lost when the phone's clock or zone changes. Tests: Task N1 (pure scheduler), Task N3 (emulator).
4. **An export that is everything, and opens in a French spreadsheet.** Every table and every row of the seed (soft-deleted transactions included, flagged), cents in JSON, `;`, BOM, decimal comma and `dd/mm/yyyy` in CSV, names with `;`, quotes and line breaks escaped, the JSON re-parsing with `exportJsonSchema`. Unsent operations on Android are sent first or named in the note. Tests: Tasks X1, X2, D2.
5. **An update that can't install the wrong file.** A build with a lower `versionCode` is offered the update at launch and from _Réglages_; the same or a higher one isn't; a download cut halfway, a file whose SHA-256 doesn't match, a missing release record and an offline launch all end with nothing installed and a clear state; _Plus tard_ isn't asked again for that build. Tests: Tasks U1, U3.

## Waves

| Wave | Lanes (parallel)                                                                                 | Starts after                                                |
| ---- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| K    | orchestrator: Task K1 (contract changes), Task K2 (copy and docs), Task K3 (dependencies, stubs) | the owner's review of this plan                             |
| 6a   | engine-checkin, api-habits, api-export, mobile-habits-data, apk-update                           | K1 to K3 committed on `phase-6`, `main` merged              |
| 6b   | web-checkin, mobile-checkin, web-settings, mobile-settings, notifications                        | 6a merged and the orchestrator's between-waves step (below) |

Lane branches `p6/<lane>` from `phase-6` (`scripts/swarm/lane.sh new 6 <lane>`), run with the `pocket-wave` workflow (`phase: 6`), merged into `phase-6` by the orchestrator after review. In 6b, mobile-checkin, mobile-settings and notifications take the emulator lock in turn (notifications last: its emulator check needs the other two's screens for the deep links). apk-update's emulator check (U3) needs a release build and a local release record; it takes the lock in 6a, while no other 6a lane needs the emulator.

Why two waves, not the roadmap card's five lanes in one: the screens need the engine's real figures, the routes and the phone's data (Phase 3's first 3a run showed the cost of coding against stubs), and both settings screens host a section another lane owns (reminders, the version row). The roadmap's five lanes become ten, as in Phases 3 to 5: the card's check-in splits into engine, server, data and the two screens; export splits into its server and the two settings screens; settings-archive into the two settings screens; notifications and apk-update stay whole. The roadmap's Phase 6 card is updated in the commit of this plan.

Gate: `pnpm verify --docker` green in a clean worktree. Web E2E with axe: the check-in on the seed pinned to dimanche 13 décembre 19:05 (the example's figures, a hors plan expense given a line from a chip and undone, _C’est le même solde_, _Terminer_ and Home's banner gone), _Réglages_ (start day changed to 1 with its dialog and the transition sentence, default account, export JSON and zip downloaded and parsed), _Lignes archivées_. Emulator, seed pinned to the same time: the check-in equal to the web, offline (a chip assignment queued and synced once, _Terminer_ queued); the permission dialog after setup; each notification fired at a test time and its tap landing on Add, the check-in and the close; _Réglages_ with reminders changed offline; the export saved and opened; an update offered from a local release record with a higher build, downloaded, checked and handed to the installer, and a tampered file refused. Screenshots shown to the owner. Then the roadmap's gate: **every item of the definition of done ticked by the owner** ([04-v1-scope](../../spec/04-v1-scope.md#definition-of-done-for-v1)); item 4 (close a real month on the phone) waits for décembre to end on 4 janvier 2027, as Phase 5 recorded.

**Seed figures the lanes check against** (example world; today dimanche 2026-12-13, 19:05 Paris, unless said):

- **The example week** (lundi 7 → dimanche 13 décembre), with what weekly-check-in.md § The example adds to the fixture's transactions in the test (Courses 12,50 € vendredi 11, _Boulangerie_ 4,20 € samedi 12 paid in Espèces, Électricité validated at 71,20 €, Téléphone 15,99 € on the 12th): spent **18900**; Courses **3450** of 3500; hors plan Pharmacie 740 (9 déc.) and Boulangerie 420 (12 déc.); due next week (14 → 20 déc.) Netflix 1349 and Prêt étudiant 9500, both le 15, automatic; Compte courant **139516**; the month line _Reste à dépenser en décembre_ **76575**, **3329** par jour over 23 days.
- **The start day** changed on 10 décembre 2026 from 5 to 1: décembre keeps 5 déc. → 4 janv.; janvier 2027 runs 5 → 31 janvier; février starts on the 1st; `closeFirst` and the first month (juillet 2026) unchanged.
- **The export** of the seed: every table's row count equals the database's; the JSON parses with `exportJsonSchema`.

## Decisions taken for this phase (orchestrator)

- **Lanes.** Ten, in two waves (above). **engine-checkin** owns `engine/checkin.ts` and the shared wording (`ui/checkin.ts`, `ui/notifications.ts`). **api-habits** owns the check-in route, the check-ins and reminders writes (routes and sync), the closed-month edit log, the start-day guards and the summary's banner input. **api-export** owns the two export routes and the release route. **mobile-habits-data** gives the phone its check-in input, queued done and reminders, the export download and the log in the cache, so the mobile 6b lanes are only screens. **apk-update** is whole and starts in 6a: it depends on nothing but K.
- **A week's check-in is stored** (Task K1): table `check_ins` (`week` IsoDate, the Monday, unique; `done_at` timestamp). `POST check-in/done {week}` is an idempotent upsert (a second _Terminer_ keeps the first `done_at`); the phone queues it as sync kind `checkIn.done`; `bootstrap` carries the last eight weeks' rows. _Fait dimanche à 19:05_ reads `done_at` in Paris time. Nothing else of the check-in is stored: assignments are transaction upserts, the balance check is the correct-balance route.
- **Which week, and the banner** (one shared helper each, lane engine-checkin): the week to review is the week that ended most recently if it isn't done and ended less than two days ago, else the current week so far. The banner shows from the reminder's day and time (`settings.reminders.weeklyDay`, `weeklyTime`) until the end of Monday, if that week isn't done, **whether or not the weekly reminder is on** (the banner is not a notification; it follows the day the owner chose). The web reads it from the month summary (`checkIn: { week, spent } | null`, Task K1), computed by the server with Paris time; the phone computes it from its cache with the same helper.
- **The engine takes the next budget month when it needs it** (Task K1, signature change): `weekReview(input, week, today, next?)`, where `next` is the following budget month's `MonthInput`, passed when the reviewed week or next week reaches it. Without it a week straddling two budget months would lose next week's due items and part of its spending. `WeekReview` gains `monthReminder` (`leftToSpend`, `perDay`, `monthEnd`), `lateChanges` (`{ fromMonth, intoMonth, amount }[]`, the `lateChange` entries updated in the week), `straddle` (null or the two ranges, for _Du 1er au 4 janvier en décembre…_), `firstWeek` (null or the setup date) and `done` (null or `doneAt`). Chip suggestions stay on the clients (they use each app's line-picker ranking, never the description).
- **Reminders are queued from the phone** (Task K1): sync kind `settings.reminders` with a partial `reminders` body, last write wins. Android applies a change at once (schedules or cancels) and queues it, so _Réglages_' reminder rows work offline, as settings.md says; the start day and the default account stay online only (_Disponible en ligne_).
- **The closed-month edit log** (carried from Phase 5, Task K1): table `closed_month_edits` (`month` MonthKey, `transaction_id` → transactions, set null; `kind` `added` \| `edited` \| `movedOut` \| `deleted` \| `restored`; `at`), one row per closed month a write touches, written by the transactions service beside `carryLateChanges`, in the same database transaction, through the route and the sync. _Ajoutée après clôture_ then lists, on both apps, what Phase 5 listed plus every transaction with a `movedOut` row for that month (shown in its current month), for good. `bootstrap` carries the rows of its 13 months; a reopen deletes the month's rows (its next close starts a new snapshot); the export carries them.
- **Reminders on the phone** follow patterns.md § Notifications exactly: two channels (_Rappels_, _Clôture du mois_), inexact local notifications, _Rappel du soir_ only if nothing was logged that day (this phone or synced), the weekly text frozen at scheduling and rescheduled after every sync and save, the close reminder at 09:00 on the new month's first day if the previous month isn't closed, the permission asked by the explanation dialog when setup finishes on Android (or the first launch after a web setup), never at first launch. The weekly notification carries **no figures** (owner, 11 December, after wave 6b): _Le point de la semaine_ / _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._ The first plan, a private notification whose lock-screen version is the title alone, can't hold: Android 17 ignores an app's channel lock-screen visibility (checked on the emulator: a channel created secret reads back as no override), expo-notifications 58 can't set a notification's own visibility or public version, and a phone left on Android's default "show all content" shows a private notification in full anyway. Hiding the figures would need native code; dropping them needs none. Deep links: `pocket://ajouter` (exists), `pocket://point` → `/check-in`, `pocket://cloture` → `/close/[month]` for the earliest unclosed past month (Home if none); setup unfinished → setup.
- **Export** follows patterns.md § Export: `GET export.json` (one file, `exportJsonSchema` + `checkIns` + `closedMonthEdits`, soft-deleted transactions included with their `deletedAt`, `sync_ops` left out: it is a technical ledger) and `GET export.zip` (`operations.csv`, `lignes.csv`, `comptes.csv`, `poches.csv`, `mois.csv`, plus `groupes.csv`, `etiquettes.csv`, `virements-a-faire.csv`, `reports.csv`, `montants-par-mois.csv` (overrides), `debut-du-mois.csv` (month-start rules) and `points-de-la-semaine.csv`, since "everything" includes them; the settings row and `closedMonthEdits` are in the JSON only; headers per 09-content § Export files; UTF-8 with BOM, `;`, decimal comma, `dd/mm/yyyy`, French headers from 09-content). Both read the database in one repeatable-read transaction. File names `pocket-export-[date].json` / `.zip` with Paris's date. Android saves through the system's folder picker (Storage Access Framework), then _Export prêt_ with _Ouvrir_ (patterns.md's flow, which settings.md contradicts with a share sheet: settings.md changes in Task K2). Unsent operations are sent first; if they can't be, the note _[n] opérations pas encore envoyées ne sont pas dans l’export._ shows under the buttons.
- **The in-app update** (Task K1 and lane apk-update): `deploy/publish-apk.sh` sets `android.versionCode` to the number of commits on the built commit (`git rev-list --count HEAD`: it only grows, since `main` only moves forward) through an `app.config.ts` that reads `POCKET_VERSION_CODE` (Task K3 moves `app.json` into it), and publishes `pocket.apk.json` beside the APK: `{ versionCode, versionName, commit, sha256, size, publishedAt }`, written after the APK's upload so a reader never sees a record ahead of its file. The web serves it as `GET /api/app/release` (typed in `apiRoutes`, 404 when there is none; it reveals nothing the public APK doesn't). The phone checks at launch (at most once every 6 hours, never on the Add shortcut's cold start, which must reach the keypad in 1,5 s) and from _Réglages_; it downloads `/pocket.apk` into its cache folder, compares the SHA-256 (`expo-crypto` over the file's bytes, or the file API's digest if it has one), and only then hands it to the installer (`ACTION_VIEW` with a content URI, `REQUEST_INSTALL_PACKAGES`). The update's states are one pure reducer (idle, checking, available, downloading, verifying, ready, failed, upToDate), so Phase 7's resilience pass can write its table from it.
- **The version footer** in _Réglages_: _Pocket [version]_ with the build number, the server and _Synchronisé à [heure]_ (Android), as settings.md draws it. `versionName` stays `0.1.0` until Phase 7 ships v1, which sets it to `1.0.0`.
- **Settings' start day** reuses `POST settings/start-day` and its dialog (_Changer le début du mois ?_); the sheet's live sentence follows the audit's pinned result rule (patterns § Computed results: pinned above _Enregistrer_). api-habits adds the guard tests Phase 5 asked for: the first rule (`rules[0].fromMonth`) is never dropped or moved, `closeFirst` and `monthToClose` don't change, closed months keep their dates.
- **The section is _Mes données_** (09-content and patterns.md; settings.md's wireframe says _Données_ and changes in Task K2).
- **The check-in's balance step is online only on Android**, as patterns.md says (no sync kind for a correction): _Corriger_ and _C’est le même solde_ show _Disponible en ligne_ offline. weekly-check-in.md § States ("the balance correction is queued") changes in Task K2. Chip assignments and _Terminer_ work offline.
- **The check-in's chips** follow weekly-check-in.md (the two most used spending lines, then _Autre…_ opening the line picker), not patterns.md's single _Choisir une ligne_ chip; patterns.md changes in Task K2.
- **Not in Phase 6:** the audit's remaining build work (see Open questions, point 5); a queued _Ignorer_ for pending transfers (round 2's follow-up, Phase 7 sync-pass); fingerprint lock and notification actions (out of v1); a start-of-week setting (backlog).

### What the audit's changes mean for Phase 6

The audit's decided spec changes (`b29e5b6`, `29b7c12`, `0b582b7`) touch Plan, Comptes, Setup, the close, Reports, Home's negative hero and Add's wording. None changes a Phase 6 screen: Settings and the check-in weren't audited (not built), and the export and the version row aren't in it. Where Phase 6 meets them:

- **Settings' start-day sheet** shows its live sentence (_Décembre ira du 5 décembre au 4 janvier._) pinned above _Enregistrer_, per the new [Computed results](../../design/patterns.md#computed-results) rule (X9).
- **_Lignes archivées_ on Android** sits in Plan's overflow, as on the web; the audit's one-line group (P4: group actions in the line editor's ⋮ menu) doesn't change it. mobile-settings touches only `PlanScreen.tsx`'s overflow items and adds the route.
- **The check-in** reuses Line row (with round 2's overspend), Upcoming row and Transaction row unchanged; the audit's undecided patterns (X1 total row, X8 trailing actions) aren't in the docs, so the check-in follows the components as written.
- **Comptes archivés** shows pots nested under their account if point 1 below is taken, following the audit's A1 (pots nested, one balance style).

### Open questions for the owner

**Settled (11 December):** the owner took every recommendation below: archived pots listed in _Comptes archivés_ with _Désarchiver_ (a new `pots/[id]/unarchive`); the update's strings as proposed (Task K2 adds them to 09-content); a private release key now (Task K3, Step 3), so the Phase 6 APK is the last one installed by hand; the closed-month edit log in this phase; the audit's second half in a round of its own after Phase 6 ships and before Phase 7's first wave; the four Expo modules, the two Android permissions and `fflate` added in Task K3. The plan's review itself is still the owner's to give before wave K.

Each had a recommendation; the plan is written with it.

1. **Archived pots.** A pot can be archived (`POST pots/[id]/archive`), but no list shows archived pots and there is no way back. Recommended: _Comptes archivés_ lists archived pots under their account (or under the archived account), each with _Désarchiver_; a new `POST pots/[id]/unarchive` (Task K1), built by api-habits, web-settings and mobile-settings. Alternative: leave archived pots unreachable in v1.
2. **The update's strings** (new in 09-content, Task K2), as recommended:

   | Where                      | French                                                                                                                              |
   | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
   | Launch dialog              | _Nouvelle version de Pocket_ / _Elle s’installe par-dessus l’actuelle. Tes données sont conservées._ / _Installer_, _Plus tard_     |
   | _Réglages_' version row    | _Pocket [version] ([build])_; under it _À jour_ or _Nouvelle version disponible_; action _Rechercher une mise à jour_ / _Installer_ |
   | Manual check, nothing new  | snackbar _Pocket est à jour._                                                                                                       |
   | Downloading                | _Téléchargement… [n] %_                                                                                                             |
   | Download failed            | _Le téléchargement n’a pas abouti._ / _Réessayer_                                                                                   |
   | Check failed               | _Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé._ / _Réessayer_                                      |
   | Install permission missing | _Autorise Pocket à installer des applis pour finir la mise à jour._ / _Ouvrir les réglages_                                         |

   _Plus tard_ means: not asked again at launch for that build; _Réglages_ still offers it.

3. **The APK's signing key.** `publish-apk.sh` runs `expo prebuild --clean` and `assembleRelease` with no signing config, so the release APK is most likely signed with the React Native template's public debug key, which anyone can sign with. The in-app update makes the key matter: Android installs an update only if it has the same key, and the SHA-256 check is the only other guard. Recommended: apk-update first confirms it (`apksigner verify --print-certs`); if so, Task K3 creates a private release keystore kept outside the repo (with a backup the owner keeps), and the Phase 6 APK is the last one installed by hand: uninstall, then install (the phone's cache is rebuilt from the server; the queue must be empty first). Alternative: keep the current key and leave it to Phase 7's security pass (then every later key change costs another manual reinstall).
4. **The closed-month edit log** (carried from Phase 5): recommended now, as in the Decisions (one table, both apps' filter correct for good). Alternative: Phase 7's sync-pass.
5. **The audit's second half.** What remains of the audit is a rebuild of shipped screens to the decided specs (its work order 3 to 11: Plan's receipt, bands and one-line groups, amount-first editor, pinned results, P8, P10, S1, S3, P15's sentence, Comptes' nested pots, the close's C1, C3 and C5, Reports' R1 and R2, Home's M1, and the money-formatting sweep). It adds no feature, so it isn't Phase 6's. It changes layouts, so it can't be Phase 7's polish either (polish changes no flow or layout). Recommended: its own round in its own session **after Phase 6 ships and before Phase 7's first wave**, so Phase 7's passes and screenshots see the final layouts. Running it beside Phase 6 would collide on `PlanScreen.tsx`, Home's banner and Comptes. Not taken on here.
6. **New native modules** (Task K3): four Expo modules and `REQUEST_INSTALL_PACKAGES`, `POST_NOTIFICATIONS`. They need a new dev build and the new APK. OK to add?

### Where the carried items go

| Carried                                                                           | Goes to                                                                                                                                            |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| An operation moved out of a closed month leaves _Ajoutée après clôture_ (Phase 5) | Task K1 (table), api-habits (writes, filter), mobile-habits-data (cache, filter); Open questions, point 4                                          |
| The owner's real close on the phone (Phase 5 gate)                                | This phase's gate, item 4 of the definition of done: waits for 4 janvier 2027                                                                      |
| The Phase 4 loans check                                                           | Unchanged: waits for the owner's real loans                                                                                                        |
| Five Dependabot alerts with no fitting fix                                        | Task K3 rechecks them after adding the new modules; Phase 7 security-pass otherwise                                                                |
| Round 2: a queued _Ignorer_ on Android                                            | Phase 7 sync-pass (unchanged). K1 adds two sync kinds; adding the pending-transfer delete and restore there too is cheap if the owner wants it now |
| Font size after a display-size change (relaunch)                                  | Phase 7 polish (unchanged)                                                                                                                         |

### What this phase hands on

- **Phase 7:** the update's reducer, the notification scheduler and the check-in's done state as pure state machines (resilience-pass's tables); the release route (security-pass); the APK signing key if point 3 isn't taken; the export's time on a year of data (perf-pass); TalkBack on the check-in, _Réglages_ and the update dialog (a11y-pass); the audit's second half before the polish (point 5); `versionName` 1.0.0 at the ship.

---

## Orchestrator, Wave K

### Task K1: contract changes

- [x] **Step 1:** schema (`packages/db/src/schema.ts`): table `check_ins` (`id`, `week` date unique, `done_at` timestamptz, timestamps); table `closed_month_edits` (`id`, `month` text, `transaction_id` → transactions on delete set null, `kind` enum `added` `edited` `movedOut` `deleted` `restored`, `at` timestamptz, timestamps; index on `month`). `pnpm db:generate`, commit `0007_*.sql`.
- [x] **Step 2:** domain and API (`packages/shared/src/{domain,api}`): `checkInSchema`, `closedMonthEditSchema`; `POST /api/check-in/done` (`checkInDone`, body `{ week }`, answers the stored row); sync kinds `checkIn.done` (`body: { week }`) and `settings.reminders` (`body: remindersSchema.partial()`); `bootstrapResponseSchema` gains `checkIns` and `closedMonthEdits` with `.default([])` (a cached bootstrap from before still parses: Phase 4's lesson); `monthSummaryResponseSchema` gains `checkIn: { week, spent } | null` (`.default(null)`); `weekReviewSchema` gains `monthReminder`, `lateChanges`, `straddle`, `firstWeek`, `done` (Decisions); `exportJsonSchema` gains `checkIns` and `closedMonthEdits` (`version` stays 1: nothing has read an export yet); `GET /api/app/release` (`appRelease`, `{ versionCode, versionName, commit, sha256, size, publishedAt }`); with point 1, `POST /api/pots/:id/unarchive`.
- [x] **Step 3:** engine signature: `weekReview(input, week, today, next?)` (Decisions); `it.todo`s for the straddle and the first week added to `checkin.test.ts`.
- [x] **Step 4:** roadmap §2.2 and §2.4 gain the new tables, routes and kinds (and Phase 5's `effects` and `carryLateChanges`, which its K1 left for later). `pnpm --filter @pocket/shared test`, `pnpm --filter @pocket/db test`, `pnpm typecheck`. Commit `feat(contracts): check-ins, reminders sync, closed-month edits, app release`.

### Task K2: copy and docs

- [x] **Step 1:** 09-content: the update's strings (Open questions, point 2, once approved); check that every string in settings.md, weekly-check-in.md and patterns.md § Notifications, § Export, § Weekly check-in is in 09-content (a missing one is added here, not by a lane); the CSV column headers per file.
- [x] **Step 2:** fix the contradictions the Decisions settle: settings.md (_Mes données_; Android export through the folder picker; the permission row's two actions per state: _Autoriser_ while undecided, _Ouvrir les réglages_ when denied; the version row; the update states); weekly-check-in.md (balance step online only on Android); patterns.md § Weekly check-in (the chips); a new _App update_ section in patterns.md (the flow, the check, _Plus tard_) and the update row in screens/settings.md; 04-v1-scope stays as is.
- [x] **Step 3:** commit `docs(content): habits and data strings` and `docs(design): settings, check-in and update as decided`.

### Task K3: dependencies and stubs

- [x] **Step 1 (on the owner's word, point 6):** from `apps/mobile`, `npx expo install expo-notifications expo-file-system expo-intent-launcher expo-application`; `apps/mobile/app.json` → `app.config.ts` (same content, `android.versionCode` from `POCKET_VERSION_CODE`, default 1; `android.permissions` with `REQUEST_INSTALL_PACKAGES`; the `expo-notifications` plugin with the monochrome pocket glyph as small icon and `primary` as color). `pnpm --filter @pocket/web add fflate`. Recheck the Dependabot alerts.
- [x] **Step 2:** stubs other lanes render (so 6b's lanes compile against each other): `apps/mobile/src/notifications/index.ts` exporting `RemindersSection` (renders nothing) and `useNotificationsBootstrap` (no-op); `apps/mobile/src/update/index.ts` exporting `VersionRow` and `useUpdateCheck` (no-op). Each lane replaces its own.
- [x] **Step 3 (with point 3):** confirm the APK's signing certificate; if it is the template's debug key, create the release keystore outside the repo, wire it into `publish-apk.sh` through `POCKET_KEYSTORE` and a Gradle signing config plugin, and tell the owner where it and its backup live.
- [x] **Step 4:** a new dev build on `emulator-5554` (lock). Commit `chore(deps): notifications, files, installer, zip`.

### Outcome of wave K (11 December)

The owner answered the six open questions with every recommendation and said "Start wave K".

- **K1** (`d0fd07a`, migration `0007_habits`): tables `check_ins` (`week` unique, `done_at`) and `closed_month_edits` (`month`, `transaction_id` set null on purge, `kind` enum, index on `month`), with `checkInSchema`, `closedMonthEditSchema` and `CLOSED_MONTH_EDIT_KINDS` in `domain/habits.ts`. Routes `checkInDone` (`POST /api/check-in/done`, body `{ week }`, any day of the week, stored as its Monday), `appRelease` (`GET /api/app/release`, `appReleaseSchema` in `api/app.ts`) and `potsUnarchive`. Sync kinds `checkIn.done` and `settings.reminders`: the web sync service answers them `rejected` `unsupported` until lane api-habits (they are not in `SUPPORTED_KINDS`); the phone's queue needs nothing until its lanes. Defaulted fields, so a cached bootstrap still parses: bootstrap `checkIns`, `closedMonthEdits` (the service answers `[]` for now); the month summary's `checkIn` banner (`checkInBannerSchema`, `null` for now, server and phone); `WeekReview` gains `monthReminder` (required), `lateChanges`, `straddle`, `firstWeek` and `doneAt` (the plan's `done`, as a timestamp so _Fait dimanche à 19:05_ can be written). The export JSON gains both tables. `weekReview(input, week, today, next?)`, with four more `it.todo`s. The seed and the web test fixture empty the two tables. Roadmap §2.2 and §2.4 updated, Phase 5's `effects` and `carryLateChanges` included.
- **K2** (`77db87c`): 09-content gains the check-in's remaining strings (suggestion chips with _Autre…_ replacing _Choisir une ligne_, the month in one line, the straddling week, the first week, _Fait [jour] à [heure]_), a Settings table, the approved update strings and **Export files**: one CSV per table with its French headers (`operations`, `lignes`, `montants-par-mois`, `groupes`, `comptes`, `poches`, `virements-a-faire`, `mois`, `reports`, `etiquettes`, `debut-du-mois`, `points-de-la-semaine`; the settings row and the edit log are JSON only). That is three files more than the Decisions listed (overrides, month-start rules, check-ins, since "everything" includes them); the Decisions now say so. settings.md: _Mes données_, the folder picker, _Autoriser_ / _Ouvrir les réglages_, the version row and a new App update subsection. weekly-check-in.md: the balance step is online only on Android. patterns.md: the chips follow the screen doc, the export's full contents, a new **App update (Android)** section. Every string of those docs is in 09-content, except filled-in examples of its templates and Android's own _Installer des applis inconnues_.
- **K3:** `expo-notifications` ~58.1.11, `expo-file-system` ~58.0.17, `expo-intent-launcher` ~58.0.3, `expo-application` ~58.1.2 (`npx expo install`); `fflate` ^0.8.4 on the web. `app.json` is kept (two tests read it) and `app.config.ts` extends it: `versionCode` from `POCKET_VERSION_CODE` (default 1, refuses anything but a positive integer), `REQUEST_INSTALL_PACKAGES`, the `expo-notifications` plugin (`notification-icon.png`, `#3A47E7`, as 07-iconography asked) and the new `plugins/release-signing.js` (tested). Stubs `src/notifications/index.ts` and `src/update/index.ts`. Dependabot: 0 open alerts; `pnpm audit --prod` clean.
- **Signing (point 3):** production's APK was signed with the public Android debug key (CN=Android Debug, SHA-256 `fac61745…3b9c`, the template's `debug.keystore`). Pocket's release key now exists: `~/.config/pocket/pocket-release.jks` (PKCS12, RSA 4096, alias `pocket`, 100 years, CN=Pocket, SHA-256 `759dd0bb…95c2`), its password in the macOS Keychain item `pocket-release-keystore`, a copy in `/Volumes/SSD/Matthieu Perso/pocket-release-key-backup/` (outside the repo). `publish-apk.sh` builds with it (`POCKET_KEYSTORE`, `POCKET_KEYSTORE_PASSWORD` or the Keychain) and refuses to upload any APK whose certificate isn't the pinned one. **Consequence:** the APK on the owner's phone is signed with the debug key, so the first APK signed with the new key can't install over it: once, after the phone's queue is empty, uninstall Pocket and install the new APK (the data is on the server). After that, updates install over each other.
- **Checks:** `pnpm typecheck` ✓, `pnpm lint` ✓ (two existing warnings), `@pocket/shared` tests ✓ (1030 + 10 todo), `@pocket/db` ✓ (26, migrations on the test Postgres), `@pocket/mobile` ✓ (1683), `@pocket/web` ✓ (1535). Android: `expo prebuild --clean` applies the plugin; a local `assembleRelease` with the key is signed CN=Pocket `759dd0bb…` with `versionCode` 1, `REQUEST_INSTALL_PACKAGES` and `POST_NOTIFICATIONS` (kept local, not uploaded); `publish-apk.sh`'s certificate check accepts it and refuses production's current APK; the new dev build is installed on `emulator-5554` and starts. Not run: E2E, `pnpm verify` (before the wave 6a merge).

---

## Lane engine-checkin (wave 6a)

**Owns:** `packages/shared/src/engine/checkin.ts` and its tests; `packages/shared/src/ui/checkin.ts` and `ui/notifications.ts` (new), their tests, their export from `@pocket/shared`.

**Reads:** 02-concepts § Week, § Weekly lines, § Weekly check-in, § Left to spend; weekly-check-in.md in full; patterns.md § Weekly check-in, § Notifications; home.md § Banners; 09-content (check-in, notifications, banner strings); this plan's Decisions (Which week, The engine takes the next budget month).

**Interfaces:** consumes `weekOf`, `leftToSpend`, `lineProgress` (weekly), `dueItems`, `accountBalance`, `budgetMonthOf`, `rowName`. Produces `weekReview` (K1's signature), `checkInWeek(today, now, checkIns)`, `checkInBanner(reminders, checkIns, now, review)`, the check-in's wording, and the three notifications' title and text.

### Task E1: the review

- [ ] **Step 1:** turn on the `it.todo`s with the seed figures above; add: a refund in the week lowers `spent`; pot-paid and bills, income, savings excluded; a weekly line with a month extra (`weeklyBase` + override) on the current week; a weekly line over its week (`+8 €`); no weekly lines; nothing spent; a week straddling décembre and janvier with `next` (spending of both, next week's due items of janvier, `straddle` set); the first week (`firstWeek` = the setup date, before-Pocket entries not listed); `lateChanges` from the `lateChange` entries updated in the week; `done` from `checkIns`.
- [ ] **Step 2:** implement. Commit `feat(shared): the weekly check-in in the engine`.

### Task E2: which week, the banner, the wording

- [ ] **Step 1:** tests then code, French typography included: `checkInWeek` (Review Focus 1's times); `checkInBanner` (from the reminder's day and time to the end of Monday, not when done, not before setup); the check-in's strings (_Semaine du 7 déc._, _dépensés du lundi 7 au dimanche 13 décembre_, _33,29 € par jour jusqu’au 4 janvier_, _Du 1er au 4 janvier en décembre, du 5 au 7 en janvier._, _Depuis tes premiers pas, mercredi 9._, _Fait dimanche à 19:05_, _Rangée dans [ligne]_, the late-change mention, the spoken labels of weekly-check-in.md § Accessibility); the notifications (`dailyReminder`, `weeklyReminder(review)` with and without hors plan, `closeReminder(month)`), with the reminder rows' subtitles (_À 20:30, si rien n’est noté_, _Dimanche à 19:00_, _Le lendemain de la fin du mois_).
- [ ] **Step 2:** commit `feat(shared): which week to review, its banner and the reminders' words`.

## Lane api-habits (wave 6a)

**Owns:** `apps/web/src/server/services/checkin.ts` (new) and its tests, `apps/web/src/app/api/check-in/**`; the `checkIn.done` and `settings.reminders` handlers in the sync service; `closed_month_edits` writes in `services/transactions.ts` (beside `carryLateChanges`) and its use in the transactions list's `afterClose` filter; the reopen's deletion of a month's edit rows in `services/close.ts`; `checkIns` and `closedMonthEdits` in `bootstrap`; `checkIn` in the month summary; the start-day guard tests in `services/settings.ts`; with point 1, `pots/[id]/unarchive`.

**Reads:** this plan's Decisions; Phase 5's `services/close.ts` and `carryLateChanges`; Phase 2's sync service; settings.md § Start day.

### Task A1: the check-in

- [ ] **Step 1:** integration tests against `createTestDb()` on the seed: `GET check-in?week=2026-12-13` (today pinned to the 13th) equals Task E1's figures (the test inserts the example's added rows); a straddling week passes `next`; `POST check-in/done` twice → one row, the first `done_at`; the same through `checkIn.done` replayed twice; `settings.reminders` through the sync patches only the given fields; the summary's `checkIn` on Sunday 19:04, 19:05, Monday 23:59, Tuesday 00:00 and after done.
- [ ] **Step 2:** implement. Commit `feat(api): the weekly check-in and queued reminders`.

### Task A2: the closed-month edit log

- [ ] **Step 1:** tests, through the route **and** the sync: add, edit, delete, restore in a closed month → one row each; re-date out of novembre into décembre → `movedOut` for novembre and the transaction listed by novembre's `afterClose` filter after the edit synced; a move between two closed months → `movedOut` for one, `edited` for the other; a reopen deletes novembre's rows; `bootstrap` carries them; nothing is written for an open month.
- [ ] **Step 2:** implement. Commit `feat(api): closed months keep a log of what changed after close`.

### Task A3: settings' guards (and archived pots)

- [ ] **Step 1:** tests: the start-day change on 10 décembre to 1 (seed figures above) leaves `rules[0]`, `closeFirst` and `monthToClose` as they were, closed months' ranges unchanged, and a second change in the same month replaces the pending rule; with point 1, `pots/[id]/unarchive` (404, 409 if the account is archived, idempotent).
- [ ] **Step 2:** implement what fails. Commit `test(api): the start day never moves the first month`.

## Lane api-export (wave 6a)

**Owns:** `apps/web/src/server/services/export.ts` (new) and its tests, `apps/web/src/app/api/export.json/`, `apps/web/src/app/api/export.zip/`, `apps/web/src/server/services/release.ts` and `apps/web/src/app/api/app/release/`, the release record in `deploy/publish-apk.sh` (with apk-update, which owns the rest of the script's changes: merge api-export first).

**Reads:** patterns.md § Export; settings.md § Export; 09-content (CSV headers, Task K2); this plan's Decisions (Export, The in-app update).

### Task X1: JSON

- [ ] **Step 1:** integration test on the seed: every table's row count equals the database's (soft-deleted transactions included, `sync_ops` left out), the body parses with `exportJsonSchema`, amounts are integers, `Content-Disposition` names `pocket-export-2026-12-10.json`, read in one repeatable-read transaction (a write between two table reads doesn't show half).
- [ ] **Step 2:** implement.

### Task X2: the CSV zip

- [ ] **Step 1:** tests: the zip holds the Decisions' files; each starts with the BOM, uses `;`, decimal comma with no thousands separator and no currency sign (`1234,56`; a negative with a plain `-`, `-12,00`, so spreadsheets read numbers, not text: the one place U+2212 isn't used, recorded in 09-content by Task K2), `dd/mm/yyyy`, French headers; a name with `;`, `"` and a line break round-trips; `week_day`, `name` and `emoji` columns present (owner round); opened by a CSV parser with `;` the totals per file equal the JSON's.
- [ ] **Step 2:** implement with `fflate`. Commit `feat(api): export everything as JSON or a zip of CSV files`.

### Task X3: the release record

- [ ] **Step 1:** tests: `GET /api/app/release` answers the record read from `POCKET_APK_FILE`'s folder (`pocket.apk.json`), 404 without it, 500 never (a malformed record is a 404 and a log line); `publish-apk.sh` writes the record after the APK (dry run with a fake APK and a local folder).
- [ ] **Step 2:** implement. Commit `feat(api): the published APK's release record`.

## Lane mobile-habits-data (wave 6a)

**Owns:** `apps/mobile/src/data/**` (the check-in's input, the queued `checkIn.done` and `settings.reminders`, `checkIns` and `closedMonthEdits` in the cache, the `afterClose` filter reading them, the export download, `loggedToday` and change events the notifications lane subscribes to).

**Reads:** this plan's Decisions; Phases 2–5's data lanes' code; patterns.md § Export (Android).

### Task D1: the check-in offline

- [ ] **Step 1:** tests: `checkInInput(today)` from the cache gives `weekReview`'s figures equal to the server's `GET check-in` on the seed (a parity test like Phase 5's D2); a straddling week passes `next`; a chip assignment is a queued `tx.upsert` keeping the name and emoji, and undo removes it; `markCheckInDone` queues `checkIn.done` and the banner goes at once; reminders patched offline are applied locally, queued once (a second change replaces the queued one) and survive a bootstrap.
- [ ] **Step 2:** implement.

### Task D2: export, the log, events

- [ ] **Step 1:** tests: `exportTo(kind, folderUri)` sends the queue first, downloads `export.json` / `export.zip` and writes it through the folder picker's URI; offline → the online-only marker; ops that couldn't be sent → the count for the note; the `afterClose` filter lists a `movedOut` row's transaction after a bootstrap (Phase 5's limit gone); `loggedToday(today)` is true after a local save and after a bootstrap bringing a web expense dated today; a change event after each sync and each local save.
- [ ] **Step 2:** implement. Commit `feat(mobile): check-in, reminders and export data`.

## Lane apk-update (wave 6a)

**Owns:** `apps/mobile/src/update/**` (replacing the K3 stub: `VersionRow`, `useUpdateCheck`, the launch dialog, the reducer, download and install), `packages/shared/src/ui/update.ts` (the strings), `deploy/publish-apk.sh` (the version code; the record is api-export's), `deploy/README.md`'s APK section, its mount in `apps/mobile/src/app/_layout.tsx` (one hook call).

**Reads:** the roadmap's Phase 6 card (_In-app update of the APK_); this plan's Decisions (The in-app update, The version footer); Open questions 2 and 3; `apps/mobile/AGENTS.md` and the SDK 58 docs of `expo-file-system`, `expo-intent-launcher`, `expo-application`.

### Task U1: the reducer and the check

- [ ] **Step 1:** tests (pure): the states and events of the Decisions; a lower installed `versionCode` → `available`; equal or higher → `upToDate`; _Plus tard_ stores the build and the launch check stays quiet for it; at most one launch check per 6 hours; never on the Add shortcut's cold start; offline → no check, `Disponible en ligne` from _Réglages_; a hash mismatch → `failed` with the check-failed state and the file deleted.
- [ ] **Step 2:** implement with the shared strings.

### Task U2: download, verify, install

- [ ] **Step 1:** implement: download to the cache folder with progress; SHA-256 of the file; `REQUEST_INSTALL_PACKAGES` granted → `ACTION_VIEW` with the content URI and the APK MIME type; not granted → the settings intent for "install unknown apps", then back. Component tests for `VersionRow` and the dialog in each state.
- [ ] **Step 2:** `publish-apk.sh`: `POCKET_VERSION_CODE=$(git rev-list --count HEAD)` for the build; refuses a code lower than the published record's. Confirm the signing certificate (`apksigner verify --print-certs`) and report it (Open questions, point 3).

### Task U3: the emulator (lock)

- [ ] A release build with code N installed; a local web server serving a record with N+1 and an APK built with N+1: the launch dialog, _Plus tard_ (quiet at the next launch), _Réglages_' row, download with progress, the check, the system installer's prompt, the app relaunched on N+1. Then a record whose `sha256` doesn't match: refused, nothing installed. Screenshots. Commit `feat(mobile): install a newer APK from inside the app`.

### Outcome of wave 6a (11 December)

The owner said "Start wave 6a". `main` had nothing new. Five lanes ran with the `pocket-wave` workflow (16 agents, about 44 minutes, one fix round). All five came back ready to merge, with nits only, and merged in the plan's order: engine-checkin, api-habits, api-export, mobile-habits-data, apk-update.

- **engine-checkin:** `weekReview` with the example week's figures to the cent (18900, Courses 3450 of 3500, 740 and 420 hors plan, Netflix and Prêt étudiant, 139516, 76575 and 3329 to 4 January, late change −1200), the straddling week with and without `next`, the start-day change, the first week. `checkInWeek` and `checkInBanner` (Paris time, until the end of Monday, the weekly switch ignored). `ui/checkin.ts` and `ui/notifications.ts`, with the reminder rows' text and spoken forms.
- **api-habits:**
  - `GET check-in` and `POST check-in/done`; the sync kinds `checkIn.done` and `settings.reminders`.
  - The bootstrap's `checkIns` and `closedMonthEdits`, and the summary's banner.
  - The closed-month edit log, Activity's _Ajoutée après clôture_ reading it, the start-day guards, archived pots with `POST pots/[id]/unarchive`.
- **api-export:** `GET export.json` and `GET export.zip` (12 CSV files, one snapshot), `GET app/release` from `pocket.apk.json`, and `publish-apk.sh` writing the record after the APK.
- **mobile-habits-data:**
  - The check-in input from the cache, with `next`; the queued `checkIn.done` and `settings.reminders`; `checkIns` and `closedMonthEdits` in the cache.
  - The export download through the folder picker; the events the notifications will listen to.
- **apk-update:**
  - The update as one pure reducer, `useUpdateCheck` (it now returns the launch dialog, which `_layout.tsx` renders after the splash), and `VersionRow` (no props: the 6b settings screen gives the block).
  - Download, SHA-256 check, install. Android 17's installer answers _Canceled_ either way, so the install permission is checked first with `expo-device`.
  - `publish-apk.sh` sets `versionCode` to the commit count and refuses a code lower than the published one.
  - Emulator run: release builds 2 → 3 → 4, debug-signed, served locally.
- **The orchestrator, at the merges:**
  - `publish-apk.sh` merged with both parts kept (`aapt2` found once; the published record's temp file named apart from the new record), and the release test taught the version check, with two new tests (a lower code refused, nothing uploaded).
  - The skipped figures tests are turned on and pass with the real engine, on the server and in the phone's parity test.
  - Local-first changes, all done:
    - 1, the export builders, now `@pocket/shared`'s `export/` with `exportJsonText`, `exportZip`, `csvFiles` and the cells; the group colors' names also moved to shared.
    - 2, `closedMonthEditsFor(before, after, closedMonths, rules)` in `engine/closed-month-edits.ts`.
    - 3, the wording.
    - The `device.ts` bug: `deferredStorage` in `storage.ts`, tested.
  - A follow-up agent on api-habits' files replaced the web's copy of the banner rule with the shared `checkInWeek` and `checkInBanner`. A Monday reminder now reviews the week before, from Monday's reminder time to the end of Monday, as the Decisions say.
  - That agent also tested the reviewed week's own rows (they were already loaded), made the balance check use `settings.defaultAccountId` and the balances service, and logged the pending transfers' delete and restore (`edited`).
  - `client_secret_*.json` is in `.gitignore` (the owner's word).
- **Settled here:**
  - A transaction moved into another closed month logs `edited` for that month, as Task A2 and the tests say, not `added`.
  - The weekly notification leaves out _… restent jusqu’au …_ when nothing is left to spend, so it never states a negative amount (owner-confirmed; then made moot after wave 6b, when the weekly text dropped its figures).
- **Carried to 6b:**
  - **mobile-checkin:** the phone's balance step must use the bootstrap's default account and balance, as the server now does; the engine's guess is only a fallback.
  - **engine-checkin's review nits, for the 6b lanes and Phase 7:**
    - On a Monday that starts a new budget month, the reviewed week falls in the previous month and its weekly lines are planned from the new month's plan.
    - `checkInWeek` doesn't know the setup day (a check-in opened on setup Monday shows the week before Pocket).
    - No test of the week of 28 December → 3 January.
    - The setup day is taken as the earliest account `startingDate`.
  - **Smaller items:**
    - `updatePendingTransfer` (a repay's amount) carries the late change but writes no log row.
    - The pot-unarchive 409 shows the generic message.
    - A queued `checkIn.done` is stamped when the server applies it, not when it was tapped.
    - Export cells starting with `=`, `+`, `-` or `@` aren't neutralised (Phase 7 security pass).
    - TalkBack announces every percent of the download.
- **Checks:** `pnpm verify` ✓ on `fca5bf6` in a clean worktree, 157 s: install, design tokens, schema drift, Biome (the two existing warnings), typecheck, web build, unit and integration tests, the Android bundle and 118 E2E tests. Not run: `--docker` (no deploy), an emulator check of the merged phase (apk-update's U3 ran on its own branch).

---

## Orchestrator, between waves

### Local-first changes (11 December, coordinator, owner-approved)

The owner plans local-first storage with end-to-end encryption and an optional Cloud Sync after Phase 6 and before Phase 7 (`docs/superpowers/specs/2026-12-11-local-first-e2ee-design.md` on branch `claude/plan-local-first-e2ee-34a45d`, not merged). The server will then stop reading budget data, so Phase 6 keeps its logic where the clients can reuse it. Wave 6a was already running when the request came, so the orchestrator applies 1, 2 and the bug at the merge:

1. **Export builders are pure functions in `packages/shared`** (the data in, the JSON and the CSV zip's files out); the routes only load the data and call them. At api-export's merge, the builders move out of `services/export.ts` with their tests.
2. **The closed-month edit log's rule is a pure function in `packages/shared`** (which rows a write into a closed month logs), called by the transactions service. At api-habits' merge.
3. **The update dialog no longer says the data is on the server:** _Elle s’installe par-dessus l’actuelle. Tes données sont conservées._ (09-content, settings.md, patterns.md changed on `phase-6`; apk-update's `ui/update.ts` follows at its merge).
4. `weekReview`, `checkInWeek` and `checkInBanner` stay in `packages/shared` (already planned).
5. The Phase 6 APK is the last one installed by hand: apk-update ships in 6a, so the build the owner installs at the ship (once, because of the new signing key) carries the in-app update.

- **Bug (before this phase):** `apps/mobile/src/data/device.ts` drops `unreadableCount`, so unreadable queue rows never reach the sync status. mobile-habits-data owns the file; fixed at its merge, with a test.

After 6a merges (api-export before apk-update for `publish-apk.sh`), with the local-first changes above applied at each merge: check the phone's check-in figures against the server on the seed (one subagent, a verdict only); confirm the stubs' interfaces the 6b lanes code against (`RemindersSection`, `VersionRow` now real); write _Outcome of wave 6a_.

## Lane web-checkin (wave 6b)

**Owns:** `apps/web/src/app/(app)/check-in/**`, `apps/web/src/ui/checkin/**` (new); Home's banner input on the web (`checkIn` from the summary) and _Faire le point_; Activity's page header text button _Faire le point_.

**Reads:** weekly-check-in.md in full, patterns.md § Weekly check-in, home.md § Banners, engine-checkin's helpers.

- [ ] **Task WC1:** the page per weekly-check-in.md § Web layout and every state of § States; chips as a toolbar (arrow keys, `Enter`); the inline _Annuler_; _Corriger_ and _C’est le même solde_ (the correct-balance route); _Terminer_ / _Fermer_; return to where it was opened.
- [ ] **Task WC2:** Home's banner (priority 3) and Activity's _Faire le point_.
- [ ] **Task WC3:** `e2e/check-in.spec.ts` with axe on the seed pinned to dimanche 13 décembre 19:05 (the gate's web check-in); screenshots 375 and 1280, light and dark, 200 %.

## Lane mobile-checkin (wave 6b)

**Owns:** `apps/mobile/src/app/check-in.tsx`, `apps/mobile/src/ui/checkin/**` (new); Home's banner on Android (`checkIn` in `home-model.ts`); Activity's overflow _Faire le point_.

**Reads:** weekly-check-in.md § Android layout and every state, patterns.md § Weekly check-in, engine-checkin's helpers, mobile-habits-data's check-in input. From wave 6a: the balance step answers the bootstrap's default account (`settings.defaultAccountId`) and its balance, as `GET check-in` does; the engine's own pick is only a fallback.

- [ ] **Task MCI1:** the page from the cache (offline included), the four sections, chips with inline _Annuler_ and the collapse, _Autre…_ opening the line picker, the balance step (online only), _Terminer_ (queued) / _Fermer_, `?week=`; motion per weekly-check-in.md § Motion through `springLayout`.
- [ ] **Task MCI2:** Home's banner and Activity's overflow item; component tests per state.
- [ ] **Task MCI3 (emulator, lock):** the gate's check-in, equal to the web; offline assignment and _Terminer_, synced once; 200 %. Screenshots.

## Lane web-settings (wave 6b)

**Owns:** `apps/web/src/app/(app)/settings/**` (replacing the placeholder), `apps/web/src/ui/settings/**` (new); with point 1, archived pots in the web _Comptes archivés_ (`apps/web/src/ui/accounts/dialogs.tsx`'s archived list).

**Reads:** settings.md in full (after Task K2), patterns.md § Export, § Confirmations (start day), 09-content.

- [ ] **Task WS1:** _Réglages_ per settings.md § Web layout: _Budget_ (start day dialog with the live sentence pinned above _Enregistrer_, then the confirm dialog naming the transition month; default account select), _Rappels_ (the one sentence), _Mes données_ (both exports, the saving state, _Préparation de l’export…_ after 2 s, _Export prêt_, the failure with _Réessayer_), the footer; offline disables everything (app banner).
- [ ] **Task WS2:** with point 1, archived pots in _Comptes archivés_ with _Désarchiver_.
- [ ] **Task WS3:** `e2e/settings.spec.ts` with axe: the start day to 1 on the seed (dialog, the transition sentence, Plan's janvier then 5 → 31), default account, both exports downloaded and parsed (row counts), _Lignes archivées_ still reached from Plan; drop _/settings_ from `plan.spec.ts`'s unbuilt destinations; screenshots.

## Lane mobile-settings (wave 6b)

**Owns:** `apps/mobile/src/app/settings.tsx`, `apps/mobile/src/ui/settings/**` (new), the `settings` icon in Accueil's header (bars plan § Spec amended), `apps/mobile/src/app/plan/archived.tsx` and Plan's overflow item _Lignes archivées_, with point 1 archived pots in `/accounts/archived`.

**Reads:** settings.md § Android layout and every state, plan.md § Archive and delete, patterns.md § Archive versus delete, § Export; the bars design (Accueil's header actions).

- [ ] **Task MS1:** _Réglages_: _Budget_ (start-day sheet with the pinned sentence and the confirm dialog; default account select; both _Disponible en ligne_ offline), `<RemindersSection />` (notifications lane) in place, _Mes données_ (folder picker, progress in place of the row's icon, _Export prêt_ with _Ouvrir_, the unsent note, offline disabled), the footer with `<VersionRow />` (apk-update), the server and _Synchronisé à_; Home header's `settings` icon.
- [ ] **Task MS2:** `/plan/archived` (archived lines with _Désarchiver_, _Aucune ligne archivée._, online only like Plan's writes) from Plan's overflow; with point 1, archived pots.
- [ ] **Task MS3:** component tests; emulator (lock): every row light and dark, 200 %, offline; the export saved and opened. Screenshots.

## Lane notifications (wave 6b)

**Owns:** `apps/mobile/src/notifications/**` (replacing the K3 stub: the scheduler, channels, the permission flow and its explanation dialog, `RemindersSection` with its time picker and day sheet, the response handler), the `pocket://point` and `pocket://cloture` mapping in `apps/mobile/src/app/+native-intent.tsx`, its mount in `_layout.tsx` (one hook call; merge after apk-update).

**Reads:** patterns.md § Notifications in full, settings.md § Rappels and § States, 09-content § Notifications, engine-checkin's `ui/notifications.ts`, mobile-habits-data's events and `loggedToday`; `apps/mobile/AGENTS.md` and the SDK 58 docs of `expo-notifications`.

### Task N1: the scheduler (pure)

- [ ] **Step 1:** tests: `plan(reminders, state, now)` → the notifications to schedule and cancel: daily at the set time, skipped today once something is logged today; weekly with the frozen text, rescheduled when the text changes; close at 09:00 on the new month's first day if the previous month isn't closed, cancelled once it is; every time in Paris wall time (a phone in another zone, a DST change week); disabled reminders and a denied permission schedule nothing; idempotent (the same inputs give no change).
- [ ] **Step 2:** implement.

### Task N2: wiring

- [ ] **Step 1:** channels on first launch (_Rappels_, _Clôture du mois_, default importance, the glyph, `primary`); the weekly one with no figures (Decisions, _Reminders on the phone_, as amended after wave 6b); the explanation dialog when setup finishes on Android or at the first launch after a web setup (undecided only, once); `RemindersSection` (switches as single targets, the permission row per state, time picker, day sheet with `WEEK_DAY_OPTIONS`); the scheduler run after each sync, each save and each settings change; taps routed through the deep links (setup unfinished → setup).
- [ ] **Step 2:** component tests for `RemindersSection` per state; deep-link tests.

### Task N3: the emulator (lock, after mobile-checkin and mobile-settings)

- [ ] Each notification fired at a test time (the device's clock moved), its tap landing on Add, the check-in and novembre's close; the daily one not fired after a log; permission denied then allowed from _Réglages_; the lock screen showing no figures. Screenshots. Commit `feat(mobile): reminders to log, to check in and to close`.

---

## Orchestrator, after wave 6b

Merge (mobile-checkin, then mobile-settings, then notifications; the web lanes in any order), fix what the reviewers left (one worktree each, test first), `pnpm verify --docker` in a clean worktree, the gate checks (emulator and web screenshots by a subagent that returns a verdict), _Outcome of wave 6b_ and _Gate_ sections. Show the screenshots to the owner and ask before pushing `phase-6`, merging into `main`, deploying (a backup first: migration `0007` adds two tables) and publishing the APK (with point 3, the owner reinstalls by hand once). After the ship: check production (health, `GET /api/app/release` answering the new build, the routes, row counts unchanged, the two tables present), write _Shipped_, add the roadmap's **Shipped** line, then the definition of done with the owner.

### Outcome of wave 6b (11 December)

The owner said "Start wave 6b"; the coordinator relayed their go ("Yes, start 6b") and confirmed the three things settled in 6a. Before the wave, `main`'s four docs commits (the local-first spec and roadmap, Google accounts O4) merged into `phase-6` with no conflict; nothing in them changed 6b. Five lanes ran with the `pocket-wave` workflow (20 agents, about 61 minutes, one fix round; `total: weighted 28.16M (cache read 193.54M, cache write 3.72M, output 0.83M), 20 agents`). All five merged with no conflict, in the plan's order.

- **web-checkin:** `/check-in` per weekly-check-in.md: the four sections, chips as a toolbar, the inline _Annuler_, _Corriger_ and _C’est le même solde_, _Terminer_ / _Fermer_, the return to where it was opened; Home's banner and Activity's _Faire le point_. Focus follows the rows from the keyboard and every assignment is announced. `e2e/check-in.spec.ts`: no spec pins the time of day, so `beforeAll` moves the weekly reminder to Sunday 00:00 and the banner is due at any hour of the pinned Sunday; the 19:04 / 19:05 edges stay with the unit tests.
- **mobile-checkin:** the check-in from the cache, offline included, with the balance step on `settings.defaultAccountId`; Home's banner from the shared `checkInWeek` / `checkInBanner`, its day taken from the ticking clock (it was stale past midnight); Activité's overflow item.
- **web-settings:** _Réglages_ (start day with its live sentence and confirm dialog, default account, both exports with their saving and slow states, the footer); the start-day row hidden while setup is unfinished (the server treats that change as a setup change); archived pots in _Comptes archivés_; `e2e/settings.spec.ts`.
- **mobile-settings:** _Réglages_ with `RemindersSection` and `VersionRow` in place, the export through the folder picker with _Ouvrir_ (JSON opens as text), Home header's `settings` icon, `/plan/archived` from Plan's overflow, archived pots.
- **notifications:** the pure scheduler (Paris wall time, idempotent), the two channels, the permission flow and its explanation dialog, `RemindersSection`, the taps through `pocket://point` and `pocket://cloture`.
- **The owner's decision (through the coordinator: "d is fine, proceed"):** the weekly reminder carries **no figures**, _Fais le point sur ta semaine._ (+ _Des dépenses hors plan sont à ranger._). The notifications lane found on the emulator that the plan's "title only on the lock screen" can't hold: Android 17 ignores an app's channel lock-screen visibility, expo-notifications 58 sets no per-notification visibility or public version, and a lock screen left at "show all content" shows a private notification in full anyway. Decisions, 09-content, patterns.md and weekly-check-in.md changed (`5c3cb38`); the Phase 7 security pass no longer checks it.
- **The orchestrator, after the merge:**
  - Base lint: every lane fixed the same inherited failures (close testkit's unused ids, Biome format of the local-first docs) with identical edits, so they merged clean.
  - Web (`1b4911a`): _Annuler_ pressed before its assignment's PUT landed could leave the expense filed (the reviewer's one important finding); undo now waits for that PUT and a cancelled assignment arms no collapse (E2E with the PUT held back: failed before, passes after). The ended month is the reviewed week's own, even with an older month open. One export at a time; the default account takes one change at a time; a one-month range names its month once. Dead code removed (`ComptesView.archived`, the placeholder page).
  - Mobile (one agent in its own worktree, merged): a refused permission reads as denied (_Ouvrir les réglages_ after the first refusal, as settings.md says); the evening reminder scheduled 60 days ahead, not 14 (at most 63 alarms); the reminder rows speak what their switches show; the reminders' wiring extracted to `wiring.ts` and tested; _Autre…_ ranks the expense's own month's lines; undo no longer makes the row leave and come back; archived lines in Plan's group order; a failed unarchive still refreshes.
  - The emulator pass (a subagent, on the merged code): the check-in's figures equal the web's; offline, an assignment and _Terminer_ queued and synced once (1 `check_ins` row, 2 ops); _Réglages_ in every state at 100 % and 200 %, light and dark, offline; the export saved and opened; the deep links warm and cold, setup unfinished → setup; the permission refused then allowed; the weekly and close notifications fired at test times and their taps. It found two bugs, fixed in `c12b181`: hardware back on a check-in opened cold from the notification left the app (now Home, as the close and Add do); the _Rappels_ block had no side margin.
- **Carried to Phase 7:**
  - The sync status counts only transactions in the queue (_1 en attente_ with a queued `checkIn.done` too); _Synchronisé à_ reads the last bootstrap, not the last push.
  - web-checkin nits: _C’est le même solde_ sends the balance read at load (another tab's change becomes a silent adjustment, the snackbar says 0,00 €); no test of the offline state; the collapse's grid padding makes the list jump; the balance field isn't the dense one (needs a system variant); no test of the refocus after _Autre…_.
  - web-settings nits: no component test of the export failure and the 2 s _Préparation de l’export…_; the start-day trigger is a button, not the select-like trigger the spec draws.
  - mobile-settings nits: no component test of the screen's wiring (the sheet → dialog → save); the archived pot row's balance layout; the export row's spinner is React Native's, not Expo UI's `LoadingIndicator` (as the close already does).
  - Alarms are inexact with a one-hour window: on an unplugged emulator they fired only at the window's end (patterns.md intends inexact).
- **Checks:** `pnpm verify` ✓ on `ab959ba` in a clean worktree, 143 s, 130 E2E tests; `scripts/swarm/check.sh mobile shared` ✓ on `c12b181` (3117 tests). The gate (`--docker`, the second emulator pass and the web screenshots) follows in _Gate_.

## Gate (11 December)

The owner gave the word to ship once the phase is done (through the coordinator: "Aim for full deployment once done").

- **`pnpm verify --docker`** ✓ on `c12b181` in a clean worktree, 140 s: install, design tokens, schema drift, Biome, typecheck, web build, unit and integration tests, the Android bundle, both production Docker images with migrations and the smoke test, 130 E2E tests.
- **Web E2E with axe**, screenshots by `E2E_SHOTS=1` (12 tests ✓): the check-in on the seed pinned to Sunday 13 December with the example's figures to the cent (189,00 €, Courses 34,50 € sur 35 €, 765,75 € and 33,29 € par jour jusqu’au 4 janvier, −12 € reportés, Pharmacie and Boulangerie hors plan, Netflix and Prêt étudiant, 1 395,16 €), a chip assignment and its undo (also before its PUT lands), _C’est le même solde_, _Terminer_ and Home's banner gone; _Réglages_ (the start day to 1 with its dialog and the transition sentence, the default account, both exports downloaded and parsed); archived pots and _Lignes archivées_. In `/private/tmp/pocket-shots/p6-web-checkin/` and `p6-web-settings/`.
- **Emulator, first pass** (merged code, a subagent; `/private/tmp/pocket-shots/p6-emulator-gate/`): the check-in equal to the web, offline assignment and _Terminer_ queued and synced once; _Réglages_ in every state; the export saved and opened; the deep links; the permission refused then allowed. Two bugs found and fixed (`c12b181`, see _Outcome of wave 6b_).
- **Emulator, second pass** on `c12b181` (`/private/tmp/pocket-shots/p6-gate/`), all five ✓:
  - _Des rappels ?_ after setup on the phone and at the first launch after a web setup, once each; _Autoriser_ while undecided.
  - The weekly notification without figures (_Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._), its tap on the check-in; the lock screen shows only the app's icon; the daily one skipped on a day with an entry and its tap on Add; the close one (_Décembre est terminé_) on 5 January 09:00, its tap on _Clôture de décembre_.
  - Hardware back after a cold `pocket://point` lands on Home.
  - Reminders changed offline (21:30, Samedi): the alarms follow at once; online, one sync op reaches the server.
  - The update: offered at launch and in _Réglages_, downloaded, checked, the install permission asked, Android's installer prompt reached; a tampered `sha256` refused with nothing installed; the same `versionCode` offers nothing.
- **Known issue, carried:** after the _Installer des applis inconnues_ detour, cancelling Android's installer leaves _Installer_ doing nothing until Pocket restarts (`05j`). Likely `expo-intent-launcher`'s single pending promise left set by the settings page's trampoline, with the error swallowed by `handOver`'s catch (`apps/mobile/src/update/updater.ts`); not confirmed with logs. The fix (don't chain the installer onto the settings page's result, re-check the allowance when Pocket comes back to the front, and show a failure, which needs a string in 09-content) goes to the audit round. The workaround is to restart Pocket; installing without cancelling works.
- **Not checked:** an install completing over the running build and Pocket relaunching on it (6a's U3 did, on its own branch).
- **The owner's gate:** every item of the definition of done ticked by the owner ([04-v1-scope](../../spec/04-v1-scope.md#definition-of-done-for-v1)). Open, as in earlier phases: item 4 (closing a real month on the phone) waits for décembre to end on 4 janvier 2027.

## Shipped (11 December, on the owner's word: "Aim for full deployment once done", then "You do it, make sure everything is shipped")

**Merged:** `phase-6` pushed to origin; `main` fast-forwarded to `b1b8828` and pushed.

**Deployed** (11 December, 18:05 Paris):

- **Before:** production ran `06a1250` (owner round 2). `.env.production` sets neither `POCKET_E2E` nor `POCKET_TODAY`. A standalone backup first (`pocket-20261211-165929.sql.gz`, 15 `DROP TABLE IF EXISTS`): 16 transactions, 10 lines, 3 accounts, 1 pot, 0 month closes, 22 `sync_ops`, 7 migrations.
- **Deploy of `b1b8828`:** `deploy/deploy.sh` (its own backup `pocket-20261211-170515.sql.gz`), migration `0007_habits`, web container healthy; `/api/health` reports `b1b8828`. The first attempt was refused by the session's permission check; it ran on the owner's "You do it".
- **After:** 8 migrations; `check_ins` and `closed_month_edits` exist (0 rows); every row count unchanged; no error in the web logs. `/`, `/plan`, `/activity`, `/accounts`, `/ahead`, `/reports`, `/check-in`, `/settings`, `/api/bootstrap` (with `checkIns` and `closedMonthEdits`), `/api/check-in` (the week of 7 December), `/api/settings`, `/api/export.json` (16 transactions, 13 collections), `/api/export.zip`, `/api/months/2026-12/summary` answer 200.

**APK:** built from `b1b8828` by `deploy/publish-apk.sh` in a clean worktree with no `apps/mobile/.env`, signed with Pocket's release key (certificate `759dd0bb…`, as pinned), `versionCode` 1038 (47 MB). Published at `https://pocket.matthieu-mnz.fr/pocket.apk` (200, `application/vnd.android.package-archive`); `GET /api/app/release` answers `{versionCode: 1038, commit: b1b8828, sha256: 1230b2b3…}`, and the served file's SHA-256 matches it. **The owner uninstalls the old Pocket once and installs this one by hand** (the new signing key; sync the phone's queue first). From this build on, updates come from inside the app.

**Still open, on the roadmap:**

- **The owner's gate:** the definition of done ticked by the owner; item 4 (closing a real month on the phone) waits for décembre to end on 4 janvier 2027.
- **To the audit round (next):** the update's installer that can't reopen after the _Installer des applis inconnues_ detour and a cancel (Gate, known issue).
- **To Phase 7:** the items listed in _Outcome of wave 6a_ and _Outcome of wave 6b_ (engine-checkin's edge weeks, the sync status's queue count and _Synchronisé à_, the check-in's stale balance on _C’est le même solde_, the export's formula cells, the missing component tests, TalkBack on the download's percent).

**Cleaned up:** every 6b lane and both emulator-gate lanes (`lane.sh rm`, databases dropped), the fix agent's worktree, the verify, gate and APK worktrees. Lane branches stay locally.
