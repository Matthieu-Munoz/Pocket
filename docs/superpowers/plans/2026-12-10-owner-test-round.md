# Owner test round (between Phase 4 and Phase 5) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** the four things the owner found on 10 December work on the web and on Android: a weekly line can name its day and then plans one occurrence per time that day falls in the budget month; the Android keyboard never covers the focused field; a line added from a Plan group starts in that group; an expense saved with no line can carry a name and an emoji, entered on Add and shown wherever the expense is listed.

**Architecture:** three nullable columns (`lines.week_day`, `transactions.name`, `transactions.emoji`) land first with their zod fields, so no lane edits a contract. The engine gets one function for a weekly line's month base (`weeklyBase`), used by the three places that compute days ÷ 7 today, so the plan, moving money and the editor's sentence can't disagree. The wording both apps show (a weekly line with a day, a named expense's row) comes from `@pocket/shared`. The keyboard is handled once, in the phone's shared scroll view, pinned bar and sheets, with `react-native-keyboard-controller` (what Expo's SDK 58 guide recommends for edge-to-edge Android).

**Tech Stack:** as Phase 4, plus one new native dependency on the phone: `react-native-keyboard-controller` (SDK 58 pins 1.22.7), added by the orchestrator in Wave K. It needs a new dev build on the emulator and a new APK.

**Spec:** the roadmap section [Before Phase 5. Owner test round](2026-12-08-v1-roadmap.md#before-phase-5-owner-test-round) (scope and what the owner decided), [02-concepts.md § Weekly lines](../../spec/02-concepts.md#weekly-lines), [screens/plan.md](../../design/screens/plan.md) (Line editor, Fields by kind), [screens/add.md](../../design/screens/add.md), [screens/activity.md](../../design/screens/activity.md) (row anatomy, Transaction detail), [patterns.md § Keyboard and IME](../../design/patterns.md#keyboard-and-ime), [components/pocket-components.md](../../design/components/pocket-components.md) (Avatars, Transaction row, Schedule summary), [09-content.md](../../design/09-content.md). Wave K updates each of them before any lane starts.

## What this round takes from earlier phases

- **`main` is at `9d8fcaa`** (the triage of the owner's list, not pushed). Production runs `1c254dd` (Phase 4) with its APK. The round's branch is **`phase-45`**, cut from `9d8fcaa`; lane branches are `p45/<lane>`. The number is only a name: `lane.sh` and the `pocket-wave` workflow take a numeric phase and build `phase-<n>` from it (the bars redesign used 38 for the same reason).
- **Phase 1** built `plannedAmount` (`Math.round(weekly × days ÷ 7)`, an override on a weekly line is an extra) and the line editors' shared sentence (`editorSummary`). **Phase 3** added `shifted` in `engine/month.ts`, which recomputes the same base by hand for moving money. **Phase 2** built Add, the transaction rows and the search on both apps; one writer on the server (`putTransaction`) serves the route and the sync.
- **Phase 4's Wave K lesson:** a new stored field is `.nullable().default(null)` in its zod schema. The phone parses its cached bootstrap with `bootstrapResponseSchema` and drops a cache that doesn't parse, so without the default every phone would open blank offline after the update.
- **The design already asks for keyboard handling** ([patterns.md § Keyboard and IME](../../design/patterns.md#keyboard-and-ime), 04-layout, pocket-controls): the code never did it. Item 2 makes the code match; no design change.
- **Still open from earlier phases, not in this round:** the Phase 5 card's _Carried from Phase 4_ list (the owner's loans, the Dependabot alerts, the reopen after a purge, the font-size change after a display-size change).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 4 plan's constraints](2026-12-09-phase-4-savings-loans.md#global-constraints) applies. For this round:

- **Weekly lines (this round changes the roadmap's rounding rule; Task K2 rewrites it).** A weekly line with a day plans `weekly × n` cents for a budget month, where `n` is the number of dates in the month's range (start and end included) that fall on that weekday. A weekly line with no day keeps `Math.round(weekly × days ÷ 7)`. Either way a month override is an extra on top, any sign, and the plan never goes below 0. Weeks stay Monday to Sunday; a weekday is ISO (1 Monday … 7 Sunday), as in `settings.reminders.weeklyDay`.
- **This week's progress doesn't change:** spending from Monday to Sunday against the weekly amount, whatever the line's day and whichever budget month the days fall in.
- **A name and an emoji are optional, each on its own.** Add saves in one tap with neither; nothing about them is ever required or asked.
- The engine stays pure: no `Date`, no `Intl`, no I/O in `packages/shared/src/engine/`.
- UI copy only from 09-content, with French typography; a missing string is a contract change request. An emoji is the owner's data, never UI copy (09-content § Voice still holds: no emoji in Pocket's own strings).
- Don't edit `package.json`, `pnpm-lock.yaml`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/shared/src/fixtures/**`, `packages/tokens/**` (orchestrator). `packages/shared/src/{engine,ui,format}/**` belongs to lane shared-round in wave A.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, its package's tests (`scripts/swarm/test-db.sh up` first for integration tests); web lanes also the E2E specs they touch, with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to the scratchpad, `rmdir` when done. The new native module needs a fresh dev build (`pnpm --filter @pocket/mobile android`), not a Metro reload.

## Review Focus

1. **The month's edges and odd months.** The weekday that is the month's first date and the one that is its last both count (Saturday 5 December and Monday 4 January 2027 each count in décembre, 5 times); Wednesday 6 January counts in janvier only. A 27-day or 35-day transition month and start day 31 in February give the count of real dates. For any month, the seven weekdays' counts add up to the month's days. Tests: Task S1.
2. **Every place that computes the base agrees.** The plan, the room when moving money (`shifted`), the editor's sentence and both apps' figures give 140,00 € for Courses on Wednesdays in décembre, and an extra moved into the line lands on top of 140,00 €, not 155,00 €. Tests: Task S1, Task S2, Task A1, the orchestrator's check between waves.
3. **Phones that carry old data.** A cached bootstrap and queued operations written before the update (no `weekDay`, `name` or `emoji`) load and sync; the fields read as null. Tests: Task K1.
4. **A named expense through its whole life.** Name only, emoji only, both, neither; a name of spaces is no name; a 61-character name is refused with _60 caractères au maximum_; an emoji outside the list is refused; given a line later it keeps both and shows as that line's row; when that line is deleted it is _hors plan_ again under its own name; found by search on its name, on the server and offline, with the highlight never cutting an emoji in two. Tests: Task K1, Task S3, Task A2, Tasks WN2 and MN2.
5. **The keyboard on the hard cases.** The last field of the line editor with _Plus d’options_ open; a field in a sheet already at full height; 200 % font on a 360 dp phone; the pinned _Enregistrer_ stays reachable; closing the keyboard with Back puts everything back; nothing moves twice. Tests: Task MK4 (emulator), Task MK1 (the pure sizes).

## Waves

| Wave | Lanes (parallel)                                                                     | Starts after                                               |
| ---- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| K    | orchestrator: Task K1 (contracts), Task K2 (copy and docs), Task K3 (the dependency) | the owner's review of this plan                            |
| A    | shared-round, api-round, mobile-keyboard, plan-group                                 | K1 to K3 committed on `phase-45`                           |
| B    | web-plan-week, web-add-name, mobile-plan-week, mobile-add-name                       | A merged and the orchestrator's between-waves step (below) |

Lane branches `p45/<lane>` from `phase-45` (`scripts/swarm/lane.sh new 45 <lane>`), run with the `pocket-wave` workflow (`phase: 45`), merged into `phase-45` by the orchestrator after review. In wave A, merge mobile-keyboard before plan-group (both may touch `LineEditorScreen.tsx`, in different places). The mobile lanes take the emulator lock in turn.

Gate: `pnpm verify --docker` green in a clean worktree. Web E2E, with axe: a weekly line on Wednesdays reads _soit 140 €_ in décembre and Plan's totals move by 15,00 €; a line added from a group opens with that group; an expense saved with a name and an emoji shows them in Activity, in its detail and in search, and one saved with neither is unchanged. Emulator, seed pinned to 10 December: Courses set to _Mercredi_ shows 140 € on Plan and _sur 140 € ce mois-ci_ on Accueil, equal to the web; every form in Task MK4's list keeps its focused field and its button above the keyboard at 360 dp, 100 % and 200 %; airplane mode on, an expense saved with a name and an emoji shows at once, airplane mode off, one sync, the web shows the same row. Screenshots shown to the owner. Then the owner's own check on the phone, which needs the round in production and the new APK (the owner's word).

**Figures the lanes check against** (budget month `2026-12`, 5 December 2026 → 4 January 2027, 31 days): Saturdays, Sundays and Mondays fall 5 times, the other days 4 times. Courses at 35 € with no day: 155,00 € (unchanged, so every golden figure of roadmap §2.3 holds: the example world's Courses keeps no day). Courses on Wednesdays: 9, 16, 23 and 30 December → **140,00 €**; in `2027-01` (5 January → 4 February): 6, 13, 20, 27 January and 3 February → **175,00 €**; on Mondays in décembre: 175,00 €. The example world with Courses on Wednesdays: planned expenses 2 012,65 € (2 027,65 − 15,00), margin 567,35 €; _Reste à dépenser_ stays 785,65 € (a spending line's plan isn't in it).

## Decisions taken for this round (orchestrator)

### Settled (10 December)

The owner asked the session to answer every open point ("answer all open questions"), so each is settled with the plan's recommendation; nothing the roadmap section marks as decided was reopened.

1. **A named expense that later gets a line keeps both its name and its emoji.** Nothing is erased. The row becomes that line's row (the line's name, its group's avatar); the expense's name shows on the second line where a description would be, when there is no description (_Santé_ / _Pharmacie_). The emoji isn't shown while the expense has a line. If the line is removed later, the expense is _hors plan_ again under its own name and emoji. Not taken: showing neither while it has a line; erasing both (loses what the owner typed).
2. **The emoji is picked from a grid of 48 everyday emojis**, opened from the button beside the name (a sheet on Android, a popover on the web), like the icon grid of groups and pots: one tap opens it, one tap picks, no keyboard, the same on both apps. The first cell is _Aucun émoji_. The list is the one in Task K1; it can grow later without a migration. Not taken: the system keyboard's emoji panel (the app can't open it, and on a desktop it is a hidden shortcut); a grid plus a free field.
3. **A weekly line with a day reads _35 € chaque mercredi, soit 140 € en décembre (4 mercredis)_** in the editor: the count answers "why 140 and not 155" where the day is set. Plan's row keeps its month total as the figure (_140 €_) with _35 € chaque mercredi_ under it; the schedule summary's frequency reads _Chaque mercredi_; spoken, _Courses, 140 euros prévus, 35 euros chaque mercredi._ A weekly line with no day keeps today's wording (_35 € chaque semaine, soit 155 € en décembre_, _35 € par semaine_).
4. **Adding a line where no group is named** (item 3). The owner didn't say which control they used, so lane plan-group reproduces every entry point. The two controls that belong to a group must open on that group (a bug if they don't). For the ones that name none:
   - Android, Plan's ⋮ › _Nouvelle ligne_: the group in view, i.e. the first group whose header is on screen when the menu opens; else the first group. This matches what the web already does with its selected line.
   - Web, the page menu's _Nouvelle ligne_: unchanged (the selected line's group, else the first group).
   - Accueil's _Ajouter une ligne_ (both apps; it shows only while the plan has no line) and Plan's empty state: the first group, unchanged.
   - A group id that isn't an active group (archived, or not yet in the phone's cache): the first group, unchanged, and the phone refreshes its cache when Plan is pulled down, as today.
5. **The copy** in the table below and the emoji list are approved as written.

### Decided

- **Lanes.** Four in wave A, four in wave B. **shared-round** owns everything in `@pocket/shared` (the engine rule and both items' wording), so no UI lane can drift. **api-round** owns both items' server parts. The UI lanes split by screen family (Plan, Add and Activity) and by app, so two lanes never touch the same file.
- **Item 1, the contract.** `lines.week_day` (`integer`, null, check 1 to 7); `Line.weekDay: number | null`. Set only on a weekly line: a create or a patch that gives a day to another frequency is a 400 on `weekDay` (_Seule une ligne prévue par semaine peut avoir un jour_); a patch that moves a line away from weekly clears the day itself, as it already drops the overrides. Changing only the day keeps the line's overrides: an extra is still an extra.
- **Item 1, the editor.** A select _Jour_ under _Fréquence_, shown only for _Chaque semaine_: _Pas de jour fixe_ (the default, and what every existing weekly line has), then _Lundi_ … _Dimanche_. Setup's quick line form gets it through the shared fields. No helper text: the sentence at the top shows the result.
- **Item 1, what doesn't change.** _Cette semaine_ on Accueil and in Activity; the override sheet (still an extra, placeholder _0 €_); `leftToSpend`; the fixture.
- **Item 2, the approach.** `react-native-keyboard-controller`: a `KeyboardProvider` at the root; `ScreenScrollView` scrolls the focused field above the keyboard for every screen that uses it; one shared pinned bar rides above the keyboard; `FormSheet` and Add's sheets size and scroll for the keyboard. `android.softwareKeyboardLayoutMode` stays unset (resize): Expo's guide warns that `pan` with padding moves a field twice. The lane reads Expo's [keyboard handling guide](https://docs.expo.dev/guides/keyboard-handling/) and the library's docs for 1.22 before writing code, and says in its report if the library can't do one of the cases (then that case uses its `useKeyboardHandler` with Reanimated; no second library).
- **Item 3 is a bug hunt, not a redesign.** Lane plan-group reproduces first (superpowers:systematic-debugging), pins the cause with a test that fails, then fixes. If only the two controls with no group are at fault, it changes nothing there and reports: what _Nouvelle ligne_ should preselect with no group in sight is the owner's call.
- **Item 4, the contract.** `transactions.name` (`text`, null, at most 60 characters after trimming) and `transactions.emoji` (`text`, null, one of the list in Task K1). Allowed on an expense or a refund only; any other type with either is a 400 (only a broken client sends that). The stored-row schema carries no write rule, as for every other field.
- **Item 4, the row** (Activity, search results, the list behind Accueil's _Hors plan_ row, account and pot history, the sync sheet), for an expense or refund with no line:
  - title: its name, else _Hors plan_;
  - avatar: the dashed unplanned circle, holding its emoji when it has one, else `more_horiz` as today. The circle stays dashed so the row still reads as outside the plan. pocket-components § Avatars says "Don't put a letter or emoji in an avatar": Task K2 makes this the one exception;
  - second line, with a name: _Hors plan_, then the description after a comma when there is one (_Hors plan, pharmacie de garde_); the account takes the third line only when it isn't the default account. With no name: as today.
- **Item 4, Accueil doesn't change.** Its _Hors plan_ is one row with the month's total (_Hors plan, 42,50 €, 3 dépenses_); the names show in the list it opens.
- **Item 4, the detail.** A named expense with no line: its name as the title beside the avatar, and _Dépense hors plan, mercredi 9 décembre_ under the amount (_Remboursement hors plan_ for a refund). With a line (Settled point 1): a read-only row _Nom_ under _Description_.
- **Item 4, Add.** In _Dépense_ mode (refund included) with no line chosen, one row sits under the chips' caption: the emoji button (the dashed avatar itself, so it previews the row) and the field _Nom_, placeholder _Ajouter un nom_. Choosing a line hides the row and keeps what was typed; deselecting shows it again. _Revenu_ and _Virement_ never show it and save both as null. On Android the field opens the system keyboard and the keypad slides away while it is up (add.md already says so for text fields); _Terminé_ closes the keyboard and does not save. On the web it is a labelled row _Nom (facultatif)_ between _Ligne_ and _Compte_; Enter still saves. A before-Pocket entry keeps its amount-and-line-only edit.
- **Item 4, search.** The name is searched like the description, on the server (`matchesQuery`) and on the phone (`haystack`).
- **An old APK against the new server.** Its upserts carry no name or emoji, so an edit made from an old app erases them (last write wins, as for every field). Accepted: one user, and the APK ships with the deploy.
- **Not in this round:** suggesting earlier names while typing; a start-of-week setting (roadmap backlog); the CSV export's new columns (Phase 6's export lane: the JSON export carries the three fields already, through the shared schemas); the check-in's _Hors plan à ranger_ rows (Phase 6, see below).

### Copy (approved 10 December)

Task K2 adds these to 09-content; every other string the screens need is already there.

| French                                                       | Where                                                                                |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| _Jour_                                                       | line editor, field label (weekly lines)                                              |
| _Pas de jour fixe_, _Lundi_ … _Dimanche_                     | its options                                                                          |
| _Chaque lundi_ … _Chaque dimanche_                           | schedule summary, frequency of a weekly line with a day                              |
| _35 € chaque mercredi_                                       | Plan row meta, in place of _35 € par semaine_                                        |
| _35 € chaque mercredi, soit 140 € en décembre (4 mercredis)_ | line editor's sentence                                                               |
| _Courses, 140 euros prévus, 35 euros chaque mercredi._       | Plan row, spoken                                                                     |
| _Seule une ligne prévue par semaine peut avoir un jour_      | § Errors, checks the API also makes                                                  |
| _Ajouter un nom_                                             | Add, the name field's placeholder; its label is _Nom_, on the web _Nom (facultatif)_ |
| _Choisir un émoji_, _Changer l’émoji_                        | Add, the emoji button's spoken name (none chosen, one chosen)                        |
| _Émoji_                                                      | the picker's title                                                                   |
| _Aucun émoji_                                                | the picker's first cell                                                              |
| _Dépense hors plan_, _Remboursement hors plan_               | transaction detail, under the amount                                                 |
| _60 caractères au maximum_                                   | the name's length error (the existing pattern)                                       |

### What this round hands on

- **Phase 5:** `comingMonths`, `yearGrid` and the close's snapshot read planned amounts through `plannedAmount`, so they get real weeks with no work; engine-close's tests can use Courses on Wednesdays (140,00 € in décembre, 175,00 € in janvier) to prove it.
- **Phase 6:** the check-in's _Hors plan à ranger_ rows are titled by `rowName` (its design already draws them as _Pharmacie_, _Boulangerie_), and assigning a line there keeps the name (Settled point 1). The export lane adds `week_day`, `name` and `emoji` to its CSV columns. Settings' reminder day can reuse `WEEK_DAY_OPTIONS`' names.
- **Phase 7:** the a11y pass includes the emoji grid under TalkBack.

---

## Orchestrator, Wave K

### Task K1: contract changes

**Files:** `packages/db/src/schema.ts` and the generated `packages/db/drizzle/0005_*.sql`; `packages/shared/src/domain/{primitives,lines,transactions,messages,expense-emoji}.ts` (the last one new) and their tests; `packages/shared/src/fixtures/example-world.ts`; `packages/shared/src/engine/{calendar,schedule,index}.ts` (signatures only); every literal `pnpm typecheck` flags; roadmap §2.2 and Global Constraints.

**Produces:**

```ts
// domain/primitives.ts (moved from settings.ts, re-exported there)
isoWeekdaySchema                                   // z.int().min(1).max(7)

// domain/lines.ts
lineFields.weekDay: isoWeekdaySchema.nullable()    // lineSchema and lineCreateSchema: .default(null)
LineRuleInput.weekDay
// checkLineRules: weekDay != null && frequency !== "weekly" → issue("weekDay", M.weekDayNotWeekly)

// domain/messages.ts
SCHEMA_MESSAGES.weekDayNotWeekly = "Seule une ligne prévue par semaine peut avoir un jour"
EXPENSE_NAME_MAX = 60                              // tooLong(60) joins schemaMessages()

// domain/expense-emoji.ts
EXPENSE_EMOJIS: readonly string[]                  // the 48 below, in grid order
isExpenseEmoji(value: string): boolean

// domain/transactions.ts (transactionBodyFields)
name:  z.string().refine(hasNoNul, NO_NUL).trim().min(1).max(EXPENSE_NAME_MAX, { message: tooLong(EXPENSE_NAME_MAX) }).nullable()
emoji: z.string().nullable()
// transactionSchema: both .default(null), no rule.
// transactionUpsertSchema: both .default(null); emoji refined with isExpenseEmoji;
// checkTransactionRules: a name or an emoji on a type other than expense or refund → issue on that field (default message).

// engine/calendar.ts and engine/schedule.ts: stubs that throw NotImplementedError, with it.todo lists (Task S1)
occurrencesOfWeekday(range: DateRange, weekDay: number): number
weeklyBase(line: Pick<Line, "amount" | "weekDay">, range: BudgetMonthRange): Cents
```

`EXPENSE_EMOJIS` (8 per row; stored exactly as written, variation selectors included):

```
🥖 🥐 ☕ 🍕 🍔 🥗 🍺 🍷
🛒 🛍️ 👕 👟 🎁 💐 📦 🧴
💊 🩺 🦷 👓 💇 🧼 🏋️ ⚽
⛽ 🚗 🅿️ 🚆 🚌 🚲 ✈️ 🚕
🏠 🔧 🪴 🛋️ 💡 🧹 📱 💻
🎬 🎮 📚 🎵 🎟️ 🐶 🐱 👶
```

- [x] **Step 1:** schema: `lines.week_day integer null` with `lines_week_day_check (week_day between 1 and 7)`, `transactions.name text null`, `transactions.emoji text null`; update the two tables' comments (days ÷ 7); `pnpm db:generate`. The migration only adds nullable columns and one check.
- [x] **Step 2:** write the failing tests, then the zod changes above:
  - `domain/domain.test.ts`: a weekly spending line with `weekDay: 3` parses; a monthly line with `weekDay: 3` fails on path `["weekDay"]` with the message; `weekDay: 0` and `8` fail; a stored line without the key reads `weekDay: null`.
  - transactions: `name: "  Pharmacie  "` parses to `"Pharmacie"`; `"   "` fails; 61 characters fail with _60 caractères au maximum_; `emoji: "💊"` parses and `"🦄"` or `"ab"` fail on the upsert schema but parse on `transactionSchema`; a transfer with a name fails; a stored row without `name` or `emoji` reads both as null.
  - `api/routes.test.ts`: a bootstrap whose lines and transactions lack the three keys parses (the cache from before this round); a `tx.upsert` sync op whose body lacks `name` and `emoji` parses with both null.
  - `expense-emoji.test.ts`: 48 entries, no duplicate, `isExpenseEmoji("🛍️")` true (with its U+FE0F), `isExpenseEmoji("🛍")` false.
- [x] **Step 3:** `pnpm typecheck`; add `weekDay: null` or `name: null, emoji: null` to each literal it flags and change nothing else. Known ones: the fixture's `line()` helper and its transactions; `apps/web/src/server/services/{correct,transfers,due,automatic}.ts`, `lines.ts` (`createInstalmentOnce`, `createSetAsideOnce`); `apps/web/src/app/setup/preview.ts`; both apps' Add drafts (`bodyOf`, `validateDraft`, `buildSave`); `apps/mobile/src/data/{view,store}.ts`; test fixtures.
- [x] **Step 4:** the two engine stubs with their `it.todo` lists (the titles of Task S1's tests), exported from `@pocket/shared`.
- [x] **Step 5:** roadmap: the Global Constraints' rounding line (as in this plan's constraints), §2.2 rows for `lines` (`week_day` null, weekly only), `line_overrides` (the extra is on top of the weekly line's month base) and `transactions` (`name`, `emoji`), §2.3 (`occurrencesOfWeekday`, `weeklyBase`). (The round's section already links this plan.)
- [x] **Step 6:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/shared test`, `pnpm --filter @pocket/db test`, `pnpm --filter @pocket/web test`, `pnpm --filter @pocket/mobile test`. Commit `feat: owner round contracts: a weekly line's day, an expense's name and emoji`.

### Task K2: copy and docs

**Files:** `docs/spec/02-concepts.md`; `docs/design/09-content.md`; `docs/design/screens/{plan,add,activity,home,ahead}.md`; `docs/design/components/pocket-components.md`; `docs/design/patterns.md`.

- [x] **Step 1:** 02-concepts § Weekly lines: the planned-for-the-month bullet becomes the two cases of this plan's constraints, with the owner's example (35 € on Wednesdays, 5 December → 4 January: 4 × 35 € = 140 €; Wednesday 6 January is January's); the override bullet says "on top of that amount"; § Transaction gains the name and the emoji of an expense with no line (what they are, both optional, kept when it gets a line).
- [x] **Step 2:** 09-content: every row of _Copy for the owner's review_, as approved, in the sections its "Where" names; the glossary's _Fréquence_ row notes the day.
- [x] **Step 3:** screens: plan.md (the wireframe's _Jour_, a _Jour_ row in Fields by kind, the sentence, § Data's formula, § Copy); add.md (the name row in both wireframes, a line in Entry options' notes, the States table's _Amount typed, no line_, Edit mode, the web's Tab order, § Copy); activity.md (the wireframe's _Pharmacie_ row drawn as a named one, row anatomy, Transaction detail, § Copy); home.md and ahead.md (the weekly formula, wherever they state days ÷ 7).
- [x] **Step 4:** pocket-components: Avatars (the unplanned variant holds the expense's emoji when it has one; the Don't keeps letters out and names this exception), Transaction row (primary, secondary and the types table for a named expense), Schedule summary (the frequency segment _Chaque mercredi_), Line row's Plan variant (_35 € chaque mercredi_), move sources (the month base). patterns.md: decision 1 and the move-money room (the month base, not always days ÷ 7); § Adding an expense's defaults table (name, emoji: none).
- [x] **Step 5:** `pnpm lint` (the typography and book-agreement tests read these docs: `pnpm --filter @pocket/web test`). Commit `docs: owner round: weekly lines with a day, named expenses`. Then `graphify update .` from the main checkout.

### Task K3: the keyboard dependency

**Files:** `apps/mobile/package.json`, `pnpm-lock.yaml`.

- [x] **Step 1:** from `apps/mobile`: `npx expo install react-native-keyboard-controller`; check the version is the one SDK 58 pins (`node_modules/expo/bundledNativeModules.json`), then `npx expo-doctor`.
- [x] **Step 2:** `pnpm verify` (frozen install, typecheck, tests, the Android bundle). Commit `chore(mobile): react-native-keyboard-controller`. Nothing imports it yet.

### Outcome of wave K (10 December)

- **Commits on `phase-45`:** `e1fb46a` contracts (K1), `35c29c2` the dependency (K3), `76ae3a8` docs (K2), `7c421c7` a typecheck fix to K1's tests.
- **K1.** Migration `0005_week_day_and_expense_names` only adds `lines.week_day` (with `lines_week_day_check`), `transactions.name` and `transactions.emoji`, all nullable: no backfill, no backup needed beyond the deploy's usual one. `isoWeekdaySchema` moved to `primitives.ts` (settings imports it). The weekDay rule message is pinned in 09-content § Errors, so the book-agreement test holds it. Besides the plan's literals, `apps/mobile/src/data/old-cache.test.ts` pins that a cached bootstrap and a queued `tx.upsert` from before the round still parse (both read null). `occurrencesOfWeekday` and `weeklyBase` throw `NotImplementedError`, with seven `it.todo` for lane shared-round. The example world's `line()` sets `weekDay: null`, so every golden figure is unchanged.
- **K2.** The 8 docs of Step 3–4 plus 02-concepts. The wireframes of plan.md and add.md gain separate fragments (Courses on Wednesdays; the name row) rather than altering the Loyer and Courses ones, where neither control shows. The activity wireframe draws 💊 in the _Pharmacie_ avatar.
- **K3.** `react-native-keyboard-controller` 1.22.7, the version SDK 58 pins. `expo-doctor`'s one failing check is six Expo patch updates (expo 58.1.2, react-native 0.88.2, @expo/ui, expo-router, expo-status-bar, react-native-screens) that predate the round: not taken here, noted for the owner.
- **CI.** `pnpm verify` green on `7c421c7`: tokens 44, shared 783 (+26 todo), db 24, mobile 1255, web 1167, Playwright 46, the Android bundle. The first run failed on typecheck (K1's tests indexed `W.transactions[0]` unchecked); fixed in `7c421c7`.

---

## Lane shared-round (wave A)

**Owns:** `packages/shared/src/engine/{calendar,schedule,month}.ts`, `packages/shared/src/ui/{schedule,row-name}.ts` (`row-name.ts` new), `packages/shared/src/format/dates.ts`, their tests, `packages/shared/src/{ui,format}/index.ts`. **Reads:** 02-concepts § Weekly lines, pocket-components § Schedule summary and § Transaction row, 09-content (after K2).

**Consumes:** K1's `Line.weekDay`, `Transaction.name`, `Transaction.emoji`, the two stubs. **Produces:**

```ts
// engine/calendar.ts
occurrencesOfWeekday(range: DateRange, weekDay: number): number   // dates in [start, end] falling on weekDay
// engine/schedule.ts
weeklyBase(line: Pick<Line, "amount" | "weekDay">, range: BudgetMonthRange): Cents
// format/dates.ts
weekDayName(weekDay: number): string                               // "lundi" … "dimanche"
// ui/schedule.ts
WEEK_DAY_OPTIONS: readonly { value: number | null; label: string }[]  // "Pas de jour fixe", "Lundi" … "Dimanche"
weeklyMeta(amount: Cents, weekDay: number | null): string          // "35 € par semaine" | "35 € chaque mercredi"
// editorSummary, scheduleSegments, lineMeta, spokenLineLabel keep their signatures; ScheduleLine also picks weekDay
// ui/row-name.ts
type RowName = { primary: string; emoji: string | null; lead: string | null; nameAsSecondary: string | null }
rowName(tx: Pick<Transaction, "lineId" | "name" | "emoji">, lineName: string | null): RowName
```

`rowName`: with a line name → `{ primary: lineName, emoji: null, lead: null, nameAsSecondary: tx.name }`; with none → `{ primary: tx.name ?? "Hors plan", emoji: tx.emoji, lead: tx.name ? "Hors plan" : null, nameAsSecondary: null }`. Callers handle transfers and adjustments before it, as today.

### Task S1: the engine counts real weeks

- [ ] **Step 1:** failing tests in `calendar.test.ts` and `schedule.test.ts`, rules `[{ fromMonth: "2026-01", startDay: 5 }]`:
  - `occurrencesOfWeekday(budgetMonthRange("2026-12"), d)` for d = 1…7 → `[5, 4, 4, 4, 4, 5, 5]`; for `"2027-01"`, Wednesday → 5;
  - a one-week range Monday → Sunday gives 1 for each day; a 3-day range Friday → Sunday gives 0 for Wednesday;
  - for 24 consecutive months, and for a start-day change's transition months, the seven counts add up to `range.days`;
  - `weeklyBase({ amount: 3500, weekDay: 3 }, décembre)` → 14000; `weekDay: 1` → 17500; `weekDay: null` → 15500; `{ amount: 4000, weekDay: null }` → 17714;
  - `plannedAmount` for Courses with `weekDay: 3`: 14000 in `2026-12`, 17500 in `2027-01`; with an override of +2000 → 16000; of −20000 → 0; outside its start and end months → 0.
- [ ] **Step 2:** run them (`pnpm --filter @pocket/shared test -- calendar schedule`): they fail on `NotImplementedError`.
- [ ] **Step 3:** implement `occurrencesOfWeekday` with `isoWeekday` and day arithmetic (no loop over `Date`), `weeklyBase`, and call it from `plannedAmount`'s weekly branch.
- [ ] **Step 4:** `month.ts` `shifted`: replace its own days ÷ 7 with `weeklyBase`. Failing test first in `month.test.ts`: `moveMoney` of 2000 into Courses on Wednesdays writes an extra of +2000 and `moveSources` gives Courses a room of `14000 − 6430 = 7570`.
- [ ] **Step 5:** the tests pass; the existing golden tests are untouched and green. Commit.

### Task S2: the wording of a weekly line with a day

- [ ] **Step 1:** failing tests in `ui/schedule.test.ts` and `format.test.ts`, Courses at 3500, month `2026-12`:
  - `weekDayName(3)` → `"mercredi"`; `WEEK_DAY_OPTIONS` has 8 entries, the first `{ value: null, label: "Pas de jour fixe" }`, the last `{ value: 7, label: "Dimanche" }`;
  - `editorSummary` with `weekDay: 3` → `"35 € chaque mercredi, soit 140 € en décembre (4 mercredis)"`; with `weekDay: 1` → `"… chaque lundi, soit 175 € en décembre (5 lundis)"`; with `weekDay: 7` → `"(5 dimanches)"`; with `weekDay: null` → today's sentence, unchanged;
  - `weeklyMeta(3500, 3)` → `"35 € chaque mercredi"`; `weeklyMeta(3500, null)` → `"35 € par semaine"`; `lineMeta` uses it;
  - `scheduleSegments` frequency → `"Chaque mercredi"`;
  - `spokenLineLabel` → `"Courses, 140 euros prévus, 35 euros chaque mercredi."`.
- [ ] **Step 2:** implement; `editorSummary` takes its figure from `weeklyBase` (its own days ÷ 7 goes). Strings are written with their real spaces (`NBSP`, `NARROW_NBSP`). Tests pass. Commit.

### Task S3: the name of a row

- [ ] **Step 1:** failing tests in `ui/row-name.test.ts`: the six cases (line or none × name or none, with and without an emoji) give the `RowName` described above; an expense with a line and an emoji gives `emoji: null`.
- [ ] **Step 2:** implement, export from `@pocket/shared`. `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/shared test`. Commit.

---

## Lane api-round (wave A)

**Owns:** `apps/web/src/server/services/{lines,transactions}.ts` and their tests, `sync.test.ts`, `bootstrap.test.ts`. **Reads:** this plan's Decisions (items 1 and 4, the contract).

**Consumes:** K1's schemas and columns. Assertions that need Task S1's figures are written as `it.todo` with the values in their titles; the orchestrator turns them on between the waves.

### Task A1: a weekly line's day

- [ ] **Step 1:** failing tests in `lines.test.ts`: create a weekly spending line with `weekDay: 3` → 201, stored; a monthly line with `weekDay: 3` → 400 with the message on `weekDay`; patch `{ weekDay: 5 }` on a weekly line keeps its overrides; patch `{ frequency: "monthly" }` on a weekly line with a day → 200, `weekDay: null`, overrides dropped (as today); patch `{ frequency: "monthly", weekDay: 3 }` → 400; an instalment and a set-aside line are created with `weekDay: null`. `it.todo`: "summary 2026-12 with Courses on Wednesdays plans 14000" (`months.test.ts`).
- [ ] **Step 2:** `patchLine`: when the merged frequency isn't weekly and the patch names no day, set `weekDay: null` before the merged check. Tests pass. Commit.

### Task A2: an expense's name and emoji

- [ ] **Step 1:** failing tests in `transactions.test.ts`, `sync.test.ts`, `bootstrap.test.ts`:
  - an upsert with `name: "Pharmacie", emoji: "💊"` and no line stores both; the same upsert again changes nothing (`updatedAt` kept); an upsert with another name updates it;
  - giving that expense a line keeps both; deleting the line leaves the row with `lineId: null` and both intact;
  - `tx.upsert` through `POST sync` with both, then without either key (an old phone): the second stores null for both;
  - the bootstrap and `GET transactions` carry both;
  - search: `q=pharm` finds it by its name with no description; `q=PHARMACIE` and a decomposed accent fold as for descriptions;
  - validate, automatic, before-Pocket, correct-balance and _C’est fait_ rows have both null.
- [ ] **Step 2:** `putTransaction`: `name` and `emoji` in `values` (so in the insert, the update and the changed check); `matchesQuery`: `coalesce(name, '')` beside the description. Tests pass; `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/web test`. Commit.

---

## Lane mobile-keyboard (wave A)

**Owns:** `apps/mobile/src/app/_layout.tsx` (the provider only), `apps/mobile/src/ui/system/{Screen.tsx,keyboard.ts,BottomBar.tsx}` (the last two new), `apps/mobile/src/ui/plan/FormSheet.tsx`, `apps/mobile/src/ui/add/sheets.tsx`, and the pinned bar's call sites: `ui/plan/{LineEditorScreen,PlanFormScreen}.tsx`, `ui/setup/frame.tsx`, `ui/accounts/AccountForms.tsx`. **Reads:** `apps/mobile/AGENTS.md`, patterns.md § Keyboard and IME, pocket-controls (buttons pinned above the IME inset), system-components § Bottom sheets, Expo's keyboard handling guide and the library's docs.

**Produces:** `BottomBar` (`ui/system/BottomBar.tsx`): the pinned primary-button bar every full-screen form uses, which rides above the keyboard; `ScreenScrollView` reveals the focused field with no prop from its callers. Wave B's mobile lanes rely on both.

### Task MK1: the sizes, pure

- [ ] **Step 1:** failing tests in `ui/system/keyboard.test.ts` for

```ts
sheetMaxHeight(p: { window: number; top: number; bottom: number; chrome: number; keyboard: number }): number
```

keyboard 0 → `window − top − bottom − chrome` (today's value); keyboard 300 → `window − top − chrome − 300` (the keyboard replaces the bottom inset, never both); never below 0.

- [ ] **Step 2:** implement in `ui/system/keyboard.ts`. Commit.

### Task MK2: screens

- [ ] **Step 1:** component tests with `src/test/native-host.tsx`: `ScreenScrollView` renders the keyboard-aware scroll view and still forwards `ref`, `keyboardShouldPersistTaps` and its scroll handler (the collapsing header and `useFieldAnchors` keep working); `BottomBar` renders its children inside the keyboard-following wrapper.
- [ ] **Step 2:** `KeyboardProvider` in the root layout; `ScreenScrollView` becomes keyboard-aware (the focused field ends at least `space[4]` above the keyboard, or above `BottomBar` when the screen has one); `BottomBar` replaces the four hand-written pinned bars. Activity's search list pads its end by the keyboard, so the last results can be reached.
- [ ] **Step 3:** tests pass; `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/mobile test`. Commit.

### Task MK3: sheets

- [ ] **Step 1:** on the emulator, before changing anything: open the group editor sheet and focus _Nom_; note whether Compose's `ModalBottomSheet` already lifts its content for the keyboard. Write what was seen in the report: it decides whether `FormSheet` pads for the keyboard itself or only resizes.
- [ ] **Step 2:** `FormSheet` and `AddSheet`: the scroll area's cap comes from `sheetMaxHeight` with the live keyboard height, the focused field scrolls into view, the action button stays above the keyboard. No sheet moves twice.
- [ ] **Step 3:** commit.

### Task MK4: the emulator, every form

- [ ] **Step 1:** fresh dev build; `adb shell settings put secure show_ime_with_hard_keyboard 1` so the emulator shows its keyboard. At 360 dp, 100 % then 200 % font, for each form: focus its first and its last text field, check the field and the primary button are fully visible with the keyboard up, type, close the keyboard with Back, check the layout is back. Forms: the line editor (last field with _Plus d’options_ open), the instalment and set-aside forms, the account and pot forms, setup's six steps and their sheets (account, pot, quick line), the group editor, the month override, validate, move money, correct balance, the pending transfer, Add's description, tags and line search, Activity's search.
- [ ] **Step 2:** one screenshot per form with the keyboard up, into the scratchpad; the report lists each form with pass or what is wrong. `rmdir` the lock.

---

## Lane plan-group (wave A)

**Owns:** `apps/mobile/src/ui/plan/new-line-group.ts` (new) and its test, the call in `LineEditorScreen.tsx`'s `initialForm`, `apps/mobile/src/ui/plan/PlanScreen.tsx` (the group in view for _Nouvelle ligne_), `apps/mobile/src/app/plan/line/[id].tsx` only if the cause is there; `apps/web/e2e/plan.spec.ts` (the group assertions), `apps/web/src/app/(app)/plan/{page,plan-screen}.tsx` only if the cause is there. **Reads:** plan.md § Fields by kind (_Groupe_ "defaults to the group the editor was opened from"), this plan's Settled point 4.

### Task PG1: reproduce

- [ ] **Step 1:** superpowers:systematic-debugging. On the emulator (seed), from a group that isn't the first (_Logement_): (a) the _Ajouter une ligne_ row under the open group, (b) the group's ⋮ › _Ajouter une ligne_, (c) Plan's ⋮ › _Nouvelle ligne_, (d) an empty group's row, (e) a group created a minute ago on the web, before and after a refresh, (f) setup's lines step. For each: which group does _Groupe_ show? If (a) or (b) fails, log `useLocalSearchParams()` in `app/plan/line/[id].tsx` to see whether `group` arrives.
- [ ] **Step 2:** the same on the web at 390 and 1280: the group's menu, the row under the group, the page menu's _Nouvelle ligne_, Accueil's _Ajouter une ligne_, `/plan?line=new&group=<an archived group's id>`.
- [ ] **Step 3:** write the table (entry point, expected group, shown group) in the report. Then Task PG2 pins and fixes whatever differs from Settled point 4.

### Task PG2: pin, then fix

- [ ] **Step 1:** `newLineGroup(groups: Group[], groupId: string | undefined): Group | undefined` in `new-line-group.ts`, moved out of `initialForm` unchanged, with tests: the named group when it is active; the first by `sortOrder` when none is named; and the failing test that shows the cause found in PG1.
- [ ] **Step 2:** web E2E in `plan.spec.ts`: after _Ajouter une ligne dans Logement_ (the row, then the menu), `getByLabel("Groupe")` has Logement's value and _Genre_ is _Charge_; it fails first if the web is at fault.
- [ ] **Step 3:** the fix, at the cause. Then Plan's ⋮ › _Nouvelle ligne_ on Android passes the group in view (Settled point 4): a pure `groupInView(headers: { groupId: string; y: number }[], scrollY: number): string | undefined` beside `newLineGroup`, tested (the first header at or below the top of the list; none → undefined), fed by the group headers' `onLayout` and the scroll offset. Tests pass; the emulator table of PG1 again, all as expected; `pnpm lint`, `pnpm typecheck`, both apps' tests, `pnpm --filter @pocket/web e2e -- plan`. Commit.

---

## Orchestrator, between waves

Merge wave A into `phase-45` (shared-round first, then api-round, mobile-keyboard, plan-group). Turn on api-round's `it.todo`s. Extend `apps/web/src/server/services/offline-online.test.ts`: from a real bootstrap of the seeded database, with Courses patched to Wednesdays on the server and a queued expense of 7,40 € with `name: "Pharmacie"`, `emoji: "💊"` and no line, the phone's planned Courses (14000), `leftToSpend` and that row's name and emoji equal the server's after the sync. Land contract change requests in one commit. `pnpm verify`. Write _Outcome of wave A_. Then cut wave B.

### Outcome of wave A (10 December)

- **Run.** `pocket-wave` run `wf_f0d7f17e-98f`, 12 agents, no errors; every lane ready to merge, reviews found nits only. Merged into `phase-45` in the plan's order with no conflict: shared-round `4b01bd9`, api-round `24af609`, mobile-keyboard `2174445`, plan-group `2f90d99`. Between-waves commit `5f0d810`. No contract change requests.
- **shared-round.** `occurrencesOfWeekday` by day arithmetic (a RangeError outside 1–7); `weeklyBase` is now the only place a weekly month base is computed: `plannedAmount`, `shifted` (move money: moving 14500 out of Courses on Wednesdays is refused, its base being 14000) and `editorSummary` call it. `weekDayName`, `WEEK_DAY_OPTIONS`, `weeklyMeta(amount, weekDay)`, the day in `lineMeta`, `spokenLineLabel` and the schedule summary; `rowName` keys on `lineName`, so an expense whose line is gone reads hors plan under its own name. The editor sentence uses the singular for a count of 0 or 1 (only a one-day transition month). Its two nits (a stale doc comment; an undefined `weekDay` throwing) fixed in `5f0d810`.
- **api-round.** `patchLine` clears the day when the merged frequency isn't weekly; changing only the day keeps the overrides. `matchesQuery` searches the name (accents folded as for the description). Server-written rows (validate, automatic, before Pocket, correct, _C’est fait_) store neither field. Its `it.todo` is on: Courses on Wednesdays plans 14000 in décembre and 17500 in janvier, planned expenses 201265, margin 56735, every golden figure unchanged.
- **mobile-keyboard.** `KeyboardProvider`, a keyboard-aware `ScreenScrollView`, sheets sized for the keyboard (`sheetMaxHeight`). MK4 run on the emulator at 360 dp, 100 % and 200 %, every form of the list: all pass, screenshots in the session scratchpad `mk4/`. One real bug found and fixed: Description and Étiquettes opened from their chip on Add never raised the keyboard (focus asked before the sheet's window had it); `raiseUntilUp` asks again every 150 ms, at most 8 times. The final refactor of that fix (`refocusInPlace`) ran in unit tests only, not on the emulator: the gate's emulator pass covers it.
- **plan-group.** Repro table on both apps: every control that names a group (the _Ajouter une ligne_ row, the group menu, an empty group, setup's lines step, the web's row and menus) opens on that group. The only entry point off Settled point 4 was Android's Plan ⋮ › _Nouvelle ligne_ (always the first group): it now takes the group in view (`groupInView`, `headerTop`, `newLineGroup`). The web E2E _a line added from a group opens on that group_ passes from the start (the web was never at fault). It asserts _Dépense courante_ for Logement, not the plan's _Charge_: plan.md and both apps give every group but Revenus and Épargne _Dépense courante_.
- **For the owner** (gate):
  1. Item 3 doesn't reproduce on a control that belongs to a group. Plan's ⋮ only shows while the list is within 24 dp of its top (the title row collapses, `titleRowCollapsed`), so ⋮ › _Nouvelle ligne_ in practice still opens on the first group. Which control did you use, and should that menu do more?
  2. Text under a focused field (_du mois_ under _Prélevé le_, the usual amount under the month override) can sit under the pinned button: only the input box is kept 16 dp clear.
  3. At 200 %, _Corriger le solde_ cuts off _Solde dans Pocket_'s amount on the right, keyboard or not (`AccountSheets.tsx`, not this round's lanes).
- **Nits not taken:** api-round, no test that a patch of `{ amount }` keeps a weekly line's day; mobile-keyboard, `raiseUntilUp` can blur a keyboard already rising, and `AddSheet` tracks the scroll offset twice; plan-group, `groupInView`'s viewport ignores the floating dock (moot while ⋮ shows only at the top).
- **CI.** `pnpm verify` green on `5f0d810`: tokens 44, shared 815 (+19 todo), db 24, mobile 1296, web 1189, Playwright 45 first-run + 46 seeded, the Android bundle.

---

## Lane web-plan-week (wave B)

**Owns:** `apps/web/src/ui/plan/{line-form.ts,line-editor.tsx}` and their tests, `apps/web/e2e/plan.spec.ts` (the weekly cases). **Reads:** plan.md § Line editor (after K2).

**Consumes:** `WEEK_DAY_OPTIONS`, `editorSummary`, `lineMeta` from `@pocket/shared`; `Line.weekDay`.

### Task WW1: the day in the editor

- [ ] **Step 1:** failing tests in `line-form.test.ts`: `LineForm.weekDay: number | null` (`emptyLineForm` → null; `lineFormFromLine` copies it); `lineBody` sends it for a weekly line and null for any other frequency; a form switched from weekly with a day to monthly sends null.
- [ ] **Step 2:** the `Select` _Jour_ under _Fréquence_ when the frequency is weekly (options `WEEK_DAY_OPTIONS`), in `FIELD_ORDER` after `frequency`; the live sentence follows it. Setup's lines step shows it through the same editor.
- [ ] **Step 3:** E2E in `plan.spec.ts`: on the spec's own plan, open Courses, choose _Mercredi_, the sentence reads _35 € chaque mercredi, soit 140 € en décembre (4 mercredis)_; save; the row shows _140 €_ and _35 € chaque mercredi_, _Dépenses prévues_ is 15,00 € lower and _Marge prévue_ 15,00 € higher; back to _Pas de jour fixe_ restores 155 €. With axe. Screenshots at 390 and 1280, light and dark.
- [ ] **Step 4:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/web test`, the spec. Commit.

---

## Lane web-add-name (wave B)

**Owns:** `apps/web/src/ui/add/{draft.ts,add-screen.tsx,emoji-picker.tsx}` (the last new), `apps/web/src/ui/activity/{rows.ts,row-avatar.tsx,transaction-detail.tsx,highlight.ts}`, `apps/web/src/ui/accounts/accounts-view.ts` (the expense's name only), their tests, `apps/web/e2e/{add,activity}.spec.ts`. **Reads:** add.md, activity.md, pocket-components § Avatars and § Transaction row (after K2).

**Consumes:** `rowName`, `EXPENSE_EMOJIS`, `EXPENSE_NAME_MAX` from `@pocket/shared`.

### Task WN1: Add

- [ ] **Step 1:** failing tests in `draft.test.ts`: `AddDraft` gains `name: string` and `emoji: string | null`; `validateDraft` sends the trimmed name or null and the emoji, both null when the type is income or transfer; a 61-character name is an error on field `name`; `draftFromTransaction` prefills both; `draftChanged` sees a change of either; a before-Pocket edit keeps the original's.
- [ ] **Step 2:** the row _Nom (facultatif)_ between _Ligne_ and _Compte_, rendered when the mode is _Dépense_ and no line is chosen: the emoji button (the dashed avatar, 40 px, spoken _Choisir un émoji_ or _Changer l’émoji_) and the text field (placeholder _Ajouter un nom_, `maxLength` 60). `EmojiPicker`: a popover titled _Émoji_, a radio grid of _Aucun émoji_ then `EXPENSE_EMOJIS`, arrow keys move, Enter or Space picks and closes, Escape closes; built like `ui/plan/icon-picker.tsx`. Enter in the name field saves, as everywhere outside the description.
- [ ] **Step 3:** commit.

### Task WN2: rows, detail, search

- [ ] **Step 1:** failing tests in `rows.test.ts`: for an expense with no line, `rowView` gives primary _Pharmacie_, secondary _Hors plan_ (with a description: _Hors plan, pharmacie de garde_), avatar `{ kind: "unplanned", emoji: "💊" }`; with neither name nor emoji, exactly today's view; with a line and a name and no description, secondary is the name; the spoken label says the name then _hors plan_. `highlight.test.ts`: ranges over `"Café ☕ du coin"` for `q = "coin"` never start or end inside the emoji's surrogate pair.
- [ ] **Step 2:** `rows.ts` uses `rowName`; `RowAvatar`'s unplanned kind carries `emoji: string | null`, and `RowAvatarView` draws it in the dashed circle (text, sized like the icon, `aria-hidden`); the detail shows the title, _Dépense hors plan, …_ and the _Nom_ row as decided; `accounts-view.ts` names a pot payment's expense by its description, else its line, else its own name, else _Hors plan_.
- [ ] **Step 3:** E2E: save 7,40 € with _Pharmacie_ and 💊 → Activity's row, its detail, `q=pharm`; edit it, choose a line → the line's row with _Pharmacie_ under it; save another expense with only an amount → a plain _Hors plan_ row. With axe. Screenshots at 390 and 1280, light and dark.
- [ ] **Step 4:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/web test`, the specs. Commit.

---

## Lane mobile-plan-week (wave B)

**Owns:** `apps/mobile/src/ui/plan/{line-form.ts,LineFields.tsx}` and their tests, `apps/mobile/src/ui/plan/copy.ts` (the new labels). **Reads:** plan.md § Line editor (after K2), `apps/mobile/AGENTS.md`.

**Consumes:** as web-plan-week, plus wave A's `ScreenScrollView` and `BottomBar`.

### Task MW1: the day in the editor

- [ ] **Step 1:** failing tests in `line-form.test.ts`: the same cases as Task WW1 Step 1 (the two files are twins); a component test: `LineFields` renders the _Jour_ `SelectField` only when the frequency is weekly, and a kind change that resets weekly to monthly also clears the day.
- [ ] **Step 2:** implement in `LineFields.tsx` under _Fréquence_; the line editor and setup's quick line sheet both get it.
- [ ] **Step 3:** emulator, seed pinned to 10 December: Courses → _Mercredi_ → the sentence, save, Plan shows _140 €_ and _35 € chaque mercredi_, Accueil's Courses reads _sur 140 € ce mois-ci_ with _Cette semaine_ unchanged, _Reste à dépenser_ still 785,65 €; the web on the same database agrees; offline the editor is read-only as before. Screenshots light and dark, 100 % and 200 %.
- [ ] **Step 4:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/mobile test`. Commit.

---

## Lane mobile-add-name (wave B)

**Owns:** `apps/mobile/src/ui/add/{draft.ts,AddScreen.tsx,NameRow.tsx,EmojiSheet.tsx,copy.ts}` (two new), `apps/mobile/src/ui/activity/{days.ts,ActivityAvatar.tsx,TransactionRow.tsx,detail.ts,TransactionScreen.tsx,filters.ts,copy.ts}`, `apps/mobile/src/ui/accounts/comptes-model.ts` (the expense's name only), their tests. **Reads:** add.md, activity.md, pocket-components § Avatars, § Transaction row and § Keypad (after K2), `apps/mobile/AGENTS.md`.

**Consumes:** `rowName`, `EXPENSE_EMOJIS`, `EXPENSE_NAME_MAX`; wave A's keyboard handling and `AddSheet`.

### Task MN1: Add

- [ ] **Step 1:** failing tests in `draft.test.ts`: the cases of Task WN1 Step 1 for `Draft` and `buildSave`; `isDirty` sees either field; `selectLine` keeps the typed name and emoji.
- [ ] **Step 2:** `NameRow` under the chips' caption when the mode is _Dépense_ and no line is chosen: the emoji button (the dashed 40 dp avatar, 48 dp target) and the `TextField` _Nom_ (placeholder _Ajouter un nom_, `maxLength` 60, sentences capitalization, IME action _Terminé_, which closes the keyboard and doesn't save). While the system keyboard is up the keypad panel slides away and returns when it closes. `EmojiSheet`: an `AddSheet` titled _Émoji_ with _Aucun émoji_ then the grid, 6 columns, 48 dp cells, each a radio spoken as the emoji itself.
- [ ] **Step 3:** the layout rule: at 360 × 640 dp and 100 % font, the amount, the chips, the caption, the name row, the options row and the whole keypad are visible with no scrolling, and the keypad and the save key keep their size and place. If that can't hold, stop and report with a screenshot instead of shrinking anything.
- [ ] **Step 4:** commit.

### Task MN2: rows, detail, search, offline

- [ ] **Step 1:** failing tests: `days.test.ts` (the cases of Task WN2 Step 1 for `rowText` and `avatarOf`, whose unplanned kind carries `emoji`); `filters.test.ts` (`haystack` holds the name; `highlightRanges` and the emoji, as on the web); `detail.test.ts` (the title, _Dépense hors plan_, the _Nom_ row); `data/view.test.ts` (the optimistic copy of a queued upsert carries the name and the emoji; a cached transaction without the keys reads null).
- [ ] **Step 2:** implement with `rowName`; `ActivityAvatar` draws the emoji in the dashed circle; `comptes-model.ts`'s `expenseName` as on the web.
- [ ] **Step 3:** emulator, seed pinned: save 7,40 € named _Pharmacie_ with 💊 in three taps after the amount; Activity, the detail, search on _pharm_, the list behind Accueil's _Hors plan_; airplane mode on, save _Boulangerie_ 🥖 4,20 €, the row shows with _Pas encore envoyée_; airplane mode off, one sync, the web's Activity shows the same two rows; an expense with only an amount is a plain _Hors plan_ row; 200 % font on 360 dp; TalkBack reads the row as its name, the amount, _hors plan_. Screenshots light and dark.
- [ ] **Step 4:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/mobile test`. Commit.

---

## Orchestrator, after wave B

Merge, fix what the reviewers left (one worktree each, test first), `pnpm verify --docker` in a clean worktree, the gate checks above (emulator and web screenshots by a subagent that returns a verdict), _Outcome of wave B_ and _Gate_ sections. Show the screenshots to the owner and ask before pushing `phase-45`, merging into `main`, deploying (a backup first, although migration `0005` only adds nullable columns and a check) and publishing the APK. After the ship: check production (health, the routes, row counts unchanged, `week_day`, `name` and `emoji` present and null everywhere), write _Shipped_, add the roadmap section's **Shipped** line and move any follow-up to the Phase 5 card. Then `lane.sh rm` each lane.

### Outcome of wave B (10 December)

- **Run.** `pocket-wave` run `wf_86fa717d-3dc` stopped at 11:51 on the owner's usage limit, with no lane finished. The owner raised the limit and asked to keep token use low, so the workflow was stopped and wave B finished without its review and fix rounds; the merged result was checked by the full local CI instead.
- **web-plan-week** (`7e4ef40`, merged `daf328c`) and **mobile-plan-week** (`c4aa240`, merged `ceb77dd`): the select _Jour_ under _Fréquence_ from `WEEK_DAY_OPTIONS`, sent only for a weekly line, cleared when the line leaves weekly; the sentence through `editorSummary`. Web E2E: Courses on Wednesdays reads 140 € in décembre and Plan's totals move by 15 €.
- **web-add-name** (`a6cdf01`, `53d126f`, E2E `47f01ad`) and **mobile-add-name** (`9f96756`, `43b87ec`, `bd2cc30`): Add's name and emoji (the dashed avatar opens a grid of 48 with _Aucun émoji_ first: a popover on the web, an `AddSheet` of 6 columns on Android); rows, detail, search and pot payments through `rowName`; search highlights cut neither an emoji nor a decomposed accent. A queued body from before the round reads null for both (`applyQueue`).
- **Recovery.** The lanes' second agents couldn't write into the workflow's worktrees (the app keeps a session out of another's worktree), so their commits were merged into `phase-45` and their uncommitted work applied here. Fixed here: the `upserted()` default above; the E2E's two test races (wait for the picker's focus before the arrow keys; an edit loaded directly is the full `/add` page, not the dialog); a formatting slip and a test cast.
- **Not done, for budget:** the reviewers' pass on wave B; the emulator pass of mobile-plan-week and mobile-add-name (360×640 at 100 % and 200 %, the offline Pharmacie 💊 run, TalkBack on the grid). The offline-online test covers the data path; the screens on Android are unchecked.
- **CI.** `pnpm verify --docker` green on `76fa007` (run in the main checkout, clean tree): tokens 44, shared 815 (+19 todo), db 24, mobile 1342, web 1227, Playwright 47 first-run + 46 seeded, the Android bundle, both production images built, migrations on a throwaway Postgres, the web image started.

### Gate (10 December)

- Green: local CI with Docker on `76fa007`; web E2E with axe for the three web gate items (_soit 140 €_ and Plan's totals; a line from a group opens on it; a named expense in Activity, its detail and search, a plain one unchanged); offline equals online for Courses on Wednesdays and a queued Pharmacie 💊.
- Not run: the emulator checks of the gate (Courses on _Mercredi_ on Plan and Accueil, the forms at 360 dp, airplane mode). Mobile-keyboard's MK4 pass covered every form in wave A; the round's new Android screens (_Jour_, the name row, the emoji sheet) have unit tests only.
- Waiting on the owner: the go for push, merge, deploy and APK, and the three questions in _Outcome of wave A_.

### Shipped (10 December, on the owner's word: "Ship without it")

**Merged:** `phase-45` pushed and `main` fast-forwarded to `42a1144` (the gate's CI ran on `76fa007`; only this plan changed since).

**Deployed** (10 December, 13:35 Paris):

- **Before:** a standalone backup first (`/opt/pocket-backups/pocket-20261210-123348.sql.gz`): 13 transactions, 10 lines, 3 accounts, 1 pot, 0 pending transfers, 16 `sync_ops`, 5 migrations.
- **Deploy of `42a1144`** from a clean worktree: `deploy/deploy.sh` tagged the running images `:previous`, built, backed up, migrated (`0005_week_day_and_expense_names`: nullable columns and one check) and recreated the web container healthy; `/api/health` reports `{"status":"ok","db":"ok","version":"42a1144"}`.
- **After:** 6 migrations, every row count unchanged; `week_day`, `name` and `emoji` exist and are null on every row; `lines_week_day_check` is in place. `/`, `/plan`, `/activity`, `/add`, `/accounts`, `/api/bootstrap` and `/api/months/2026-12/summary` answer 200, the bootstrap carries `weekDay`, `name` and `emoji`, and the web logs show no errors. Rollback: retag `pocket-web:previous` and `pocket-migrate:previous` (deploy/README.md).

**APK:** built from `42a1144` by `deploy/publish-apk.sh` in the clean worktree (45 MB; the first try failed because the fresh worktree had no `node_modules`), published at `https://pocket.matthieu-mnz.fr/pocket.apk`; the served file's SHA-256 matches the build (`36535c7a4aeb5701…`) and its bundle's API host is `https://pocket.matthieu-mnz.fr`.

**Not checked, at the owner's word:** the emulator checks of the gate. They are on the roadmap under Phase 5, _Carried from the owner test round_, with the three questions for the owner, the wave nits and the Expo patch updates.

**Cleaned up:** the eight lane worktrees with `lane.sh rm` (databases dropped, branches kept) and the ten workflow worktrees of waves A and B (all merged).
