# Phase 4: Savings and loans (M4) Implementation Plan

> **For agentic workers:** one lane per agent, in its own worktree, using the swarm protocol in [roadmap §3](2026-12-08-v1-roadmap.md#3-swarm-protocol) and `.claude/agents/pocket-lane.md`. Each lane implements only its own section below. Steps use checkbox (`- [ ]`) syntax. Orient with `graphify query` before reading code (CLAUDE.md § graphify).

**Goal:** the trip fund and the loans are tracked without double counting, on the web and on Android: paying an expense from a pot (with its shortfall), pending transfers and _C’est fait_ (offline on Android), set-aside bills that don't hit the month, instalment purchases and set-asides created from Plan, and the Comptes page with its account, pot and loan details, balance correction and _Vérifié le_.

**Architecture:** the engine's `pots.ts` answers every pot and loan figure (what a pot covers, its pace, a loan's progress, an instalment's progress, a set-aside's proposal), and `month.ts` stops counting what a pot paid. The server's transactions service is the only code that creates or changes a `potRepay` pending transfer: it does so inside the write of the pot-paid expense, so the two never disagree. The new transfers service owns the rest of a pending transfer's life (_C’est fait_, edit, delete, restore). The phone builds the same pending transfers optimistically from its queue, so Comptes, the pot tiles and Home move offline exactly as online. Wording both apps show comes from one new `@pocket/shared` helper module.

**Tech Stack:** as Phase 3. No new dependency is planned; a lane that needs one says so in its report.

**Spec:** [02-concepts.md](../../spec/02-concepts.md) (Account, Pot, Set-aside, Instalment purchase, Left to spend, Coming months), [screens/accounts.md](../../design/screens/accounts.md) (all), [screens/plan.md](../../design/screens/plan.md) (Instalment purchase, Set-aside, Fields by kind), [screens/home.md](../../design/screens/home.md) (Banners), [screens/add.md](../../design/screens/add.md) (Entry options), [patterns.md](../../design/patterns.md) (Paid from a pot, Pots and pending transfers, Offline and sync, Undo, Confirmations and destructive actions), [components/pocket-components.md](../../design/components/pocket-components.md) (Pot tile, Account row, Loan row, Pending transfer row, Instalment progress, Avatars, Upcoming row), [components/system-components.md § Badges](../../design/components/system-components.md#badges), the [bars spec § Header, Comptes](../specs/2026-12-09-bars-design.md#header-comptes), [06-motion-haptics.md](../../design/06-motion-haptics.md) (pencil → ink), and the frozen contracts in [roadmap §2](2026-12-08-v1-roadmap.md#2-frozen-contracts-phase-0-output).

## What this phase takes from earlier ones

- **`main` is at `dc84ba4`**, one commit past `0d6559b` (the bars shipped note): `28f2fc3`, `9224e56` and the docs after them are the bars' Wave G, already deployed (`030d73b`), and `dc84ba4` carries the Android font-size relaunch to this phase. Production runs `030d73b` with its APK. `phase-4` is cut from `dc84ba4`.
- **Phase 3 is shipped** (`53a33e1`): `MonthInput`, `loadMonthInput`, `ensureAutomaticLogged`, `dueItems`, `bannerFor({ syncFailed, monthToClose, checkIn, pendingTransfers })`, `useMonthFigures`, `monthInputFor`, `deviceToday()`, `mayHaveLanded`. Pot-paid bills count as plain bills until this phase.
- **Phase 2 built the money underneath:** `potBalance` (owed back = undone `potRepay`), `loanRemaining`, `accountBalance`, `POST accounts/[id]/correct` (`transaction: null` for _C’est le même solde_), bootstrap's `pendingTransfers`, the queue's create/delete/undo rules. The `transfer.done` sync kind answers `rejected` `unsupported`.
- **The bars redesign** (D38, [bars plan](2026-12-09-bars.md)) built Comptes' header on a placeholder: title, _Soldes au 10 déc._, _· hors ligne_, no capsule, no `more_vert` until Comptes has menu items. The dock's Comptes tab is the fourth destination; Add always adds an expense, on Comptes too. Pushed screens keep the Compose small `TopAppBar`. **Phase 4's screens go under that header and dock, not the old tab bar.**
- **Moved into this phase:** the _Vérifié le_ note and the instalment last payment (wave 2c); `transfer.done` (wave 2c); the pending-transfers banner (Phase 3); paying from a pot in Add (Phase 2 Decisions); the roadmap's _Carried from Phase 3_ list (see [Where the carried items go](#where-the-carried-items-go)).
- **Hands on to later phases:** see [What this phase hands on](#what-this-phase-hands-on).

## Global Constraints

Everything in [roadmap § Global Constraints](2026-12-08-v1-roadmap.md#global-constraints) and the [Phase 3 plan's constraints](2026-12-09-phase-3-this-month.md#global-constraints) applies. In particular, for this phase:

- Integer cents. Instalments: `ceil(total ÷ count)` each, the last one the remainder (89999 in 4 → 22500, 22500, 22500, 22499). Set-aside monthly amount: `ceil(bill ÷ months)` to the cent (35000 ÷ 12 → 2917). _Il faudrait_: `ceil((target − (balance − owed back)) ÷ months left)` **to the euro** (138000 ÷ 6 → 23000). Loan _Restants_: `ceil(remaining ÷ payment)`.
- **A pot never goes below zero.** What a pot can still cover is `balance − owedBack` (its _available_), and every write that draws on a pot (a pot payment, a pending edit) re-checks it on the server under a row lock.
- Pencil for planned and pending (the pending amount, the dashed outline and bar segment, _à reprendre_), ink for real (balances, a loan's remaining, _Déjà payé_). No red near money; a negative balance is ink with U+2212; no judgement on a pot's pace.
- Tokens only. Pot tiles are white pocket cards (`pocket.object`, `pocketPath`); the pending outline is 1.5 dp dashed `pocket.pencilLine`.
- UI copy only from 09-content, with French typography; a missing string is a contract change request. Text both apps show comes from `packages/shared/src/ui/accounts.ts` (lane pots-shared).
- Don't edit `package.json`, `pnpm-lock.yaml`, `packages/db/**`, `packages/shared/src/{domain,api}/**`, `packages/shared/src/fixtures/**`, `packages/tokens/**` (orchestrator). `packages/shared/src/ui/**` is orchestrator-owned except the files lane pots-shared owns.
- Lane ends green: `pnpm lint`, `pnpm typecheck`, its package's tests (`scripts/swarm/test-db.sh up` first for integration tests); web lanes also the E2E specs they touch, with axe. Mobile: the emulator lock `mkdir /private/tmp/pocket-emulator.lock` (retry every 30 s, up to 20 minutes), screenshots to the scratchpad, `rmdir` when done. `apps/mobile/.env`'s `EXPO_PUBLIC_*` win over the shell's (`apps/mobile/AGENTS.md`).

## Review Focus

1. **Pot shortfalls and the floor.** 250 € paid from a pot holding 180 € covers 180 €, 70 € counts in the month; two pot payments on the same pot at once (web and phone) never cover more than it has; editing a pot payment upward, or a pending amount, re-checks the available amount; an empty pot covers nothing. Tests: Task E1, Task A1 (concurrent `Promise.all`), Task D2.
2. **A pending transfer's life, replayed.** _C’est fait_ sent twice gives one transfer; queued offline then undone before sending leaves nothing; undone after sending (the transfer deleted) reopens the pending row, and restoring that transfer closes it again; deleting a pot-paid expense removes its undone pending transfer, and restoring the expense brings back the same row; a done transfer survives the expense's delete. Tests: Task A1, Task A2, Task D1.
3. **Nothing counted twice.** A set-aside bill paid in full by its pot adds 0 to _committed_; paid short, only the shortfall; not settled yet, only what the pot couldn't cover today; a pot-paid expense counts only `amount − covered` in _spent_ (and in _Hors plan_, Activity's totals and the line's progress); deleting its pending transfer makes the whole expense count. Tests: Task E2, Task A1, the web-pot-flows and mobile-pot-flows tests that switch their spent sums.
4. **Instalments to the cent.** 899,99 € in 4 → 3 × 225,00 € + 224,99 € planned month by month (no override needed for the remainder); a count the ceil rule can't honour (2,00 € in 120) is a 400, not a 500; _Chaque paiement_ with uneven amounts writes one override per differing month and the total must match. Tests: Task E3, Task A3.
5. **Offline equals online, with pots.** For the seed plus a queued pot-paid expense (with shortfall) and a queued _C’est fait_, the phone's pot balances, owed back, available amounts, Home figures and badge count equal the server's after sync. Tests: Task D2, the orchestrator's check between waves.

## Waves

| Wave | Lanes (parallel)                                                     | Starts after                                                |
| ---- | -------------------------------------------------------------------- | ----------------------------------------------------------- |
| K    | orchestrator: Task K1 (contract changes), Task K2 (fixture and copy) | the owner's review of this plan                             |
| 4a   | engine-pots, pots-shared, api-pots, mobile-pots-data                 | K1 and K2 committed on `phase-4`                            |
| 4b   | web-accounts, web-pot-flows, mobile-accounts, mobile-pot-flows       | 4a merged and the orchestrator's between-waves step (below) |

Lane branches `p4/<lane>` from `phase-4` (`scripts/swarm/lane.sh new 4 <lane>`), run with the `pocket-wave` workflow (each agent in an isolated worktree that moves onto `phase-4`), merged into `phase-4` by the orchestrator after review. In 4b, the two mobile lanes take the emulator lock in turn.

Gate: `pnpm verify --docker` green in a clean worktree; the web E2E covers Comptes on the seed (figures below), spending 250 € from Voyage with its shortfall line, _C’est fait_ with undo, a pending edit and delete with undo, correct balance and _C’est le même solde_ (_Vérifié le_), an instalment and a set-aside created from Plan, the Home banner and the Comptes badge, all with axe; web screenshots of Comptes and the three details at 375 and 1280, light and dark; emulator: Comptes on the seed equals the web; airplane mode on, pay 250 € from Voyage, mark _Billets de train_'s transfer _C’est fait_, the pot tile, the badge and Home move; airplane mode off, one sync, the server equals the phone; font size 100 % → 200 % → 100 % without a relaunch. Then the roadmap's gate: the owner's trip fund and both loans show the right figures (needs Phase 4 in production: the owner's word).

**Seed figures the lanes check against** (example world, today 2026-12-10, after Task K2): Livret A 6 200,00 € = Voyage 1 800,00 € (180 € à reprendre, available 1 620,00 €) + Épargne générale 4 080,00 € + Provision assurance auto 116,68 € + Non attribué 203,32 €; Voyage _1 800,00 € sur 3 000 € (objectif juin)_, _200 € par mois, à ce rythme 2 820 € en juin_, _Pour juin, il faudrait 230 € par mois_; Provision _116,68 € sur 350 € (prélevé en juillet)_, projected 350,04 €; Prêt auto _Reste à payer 3 240,00 €_, _216 € par mois, fin en mars 2028_, _33 paiements sur 48_, _15 paiements_; Prêt étudiant 1 235,00 €, _95 € par mois, fin en décembre 2027_, _23 paiements sur 36_, _13 paiements_; Ordinateur _2 paiements sur 4_, _Déjà payé 600,00 €_, _Reste à payer 600 €_, _Dernier paiement en février_; one pending transfer, _Billets de train_, 180 €, _De la poche Voyage vers le compte courant_, _Depuis le 1er déc._; Home banner _180 € à reprendre de la poche Voyage_; badge 1.

## Decisions taken for this phase (orchestrator)

- **Lanes.** The roadmap's four become eight, as in Phase 3. **pots-shared** (4a) writes the wording both apps show, so the 4b lanes can't drift. **mobile-pots-data** (4a) gives the phone `transfer.done`, the optimistic pending transfers and the accounts data, so the mobile lanes are only screens. **web-pot-flows** and **mobile-pot-flows** (4b) take everything outside Comptes: paying from a pot in Add, the _Valider_ form for a pot-paid bill, Home's banner, the spent sums, and Plan's instalment and set-aside forms. The roadmap's Phase 4 card is updated in the commit of this plan.
- **A pot payment can be on any account.** Wave 2c's `checkPots` requires `paidFromPotId`'s pot to sit in the expense's `accountId`. That contradicts the spec and the seed: _Billets de train_ is on Compte courant, paid from Voyage in Livret A, because a savings account can't pay a card. The rule now applies only to `potId` (in `accountId`) and `toPotId` (in `toAccountId`); `paidFromPotId` must name a live pot that isn't archived, in any account. Lane api-pots changes `checkPots` and its test in `pots-and-accounts.test.ts`.
- **What a pot payment writes** (server, and the phone's optimistic copy, the same fields). An expense upsert with `paidFromPotId` set computes `covered = spendFromPot(available, amount).fromPot`, where `available` is the pot's balance minus its owed back, leaving out this expense's own undone `potRepay`. In the same database transaction, with the pot row locked (`for update`):
  - `covered > 0`: one `potRepay` pending transfer `{ fromAccountId: pot's account, fromPotId, toAccountId: the expense's account, toPotId: null, amount: covered, sourceTransactionId, sourceMonth: the expense's counted month }`. Its id is the upsert's new optional `pendingTransferId` (a client id, so a replay or the phone's optimistic copy names the same row), or a new id. A later edit updates that row's amount (and its accounts, if the expense's account or pot changed).
  - `covered = 0` (empty pot): no pending transfer, and the stored row's `paidFromPotId` is null. Add never offers an empty pot (_La poche est vide_), so this is only a race.
  - Clearing `paidFromPotId`, or deleting the expense, soft-deletes its undone `potRepay`; restoring the expense restores the rows deleted with it (same `deleted_at`) and re-checks their amount against the available amount.
  - **Invariant:** an expense has `paidFromPotId` set exactly when it has a live `potRepay`, done or not. Every view can trust the field.
  - Once the `potRepay` is done, the expense's pot can't change or be cleared: 409 `conflict` with `ERROR_MESSAGES.invalid`'s text (the wave 2c precedent) until 09-content has a sentence; Add disables the pot option. Its amount can still change; what the budget sees is `min(amount, repay amount)`.
- **What counts in the month.** `potCovered(tx, pendingTransfers)` = `min(tx.amount, Σ live potRepay amounts with sourceTransactionId = tx.id)`, done or not. An expense counts `amount − potCovered` in _spent_ (and the refund rule is unchanged). A bill line with `paidFromPotId`: settled, its actual counts in _committed_ minus `potCovered` of its transactions; not settled yet, only `max(0, planned − available)` of its pot today. `planSummary`'s expenses already leave out bills with `paidFromPotId` (Phase 1); nothing changes there.
- **_C’est fait_** (`POST transfers/pending/[id]/done`, and the `transfer.done` sync kind): writes a `transfer` transaction `{ id: body.transactionId ?? newId(), accountId: fromAccountId, potId: fromPotId, toAccountId, toPotId, amount: the pending amount, date: body.date (≤ today, else 400 futureDate), source: "manual" }` and sets `doneAt` and `transferTransactionId`. A second call answers the stored pair (200); a done row with another `transactionId` answers the stored pair too. A deleted pending transfer is 404.
- **Undoing _C’est fait_ is deleting its transfer.** Deleting a transaction that a pending transfer names as `transferTransactionId` sets that row's `doneAt` back to null (the id stays); restoring the transaction sets `doneAt` to now. The snackbar's _Annuler_ is a plain transaction delete, so it works offline through `tx.delete`, and a transfer deleted later from Activity reopens its pending row the same way. A later _C’est fait_ on a reopened row with a new `transactionId` replaces `transferTransactionId`.
- **Pending transfers can be edited and deleted** (accounts.md § Interactions), online only on both apps (_Disponible en ligne_ on Android offline): new routes `PATCH transfers/pending/[id]` `{ amount }`, `DELETE transfers/pending/[id]` (soft, `deleted_at`) and `POST transfers/pending/[id]/restore` (the snackbar's undo). Only an undone row can be edited or deleted (409 otherwise). A `potRepay`'s amount stays within `1 … min(expense amount, available + its own amount)`; any other kind drawing on a pot stays within its available amount; above it, 400 with the pot sentence. Deleting a `potRepay` also clears its expense's `paidFromPotId` (the expense counts in the month: _La dépense comptera dans le budget de décembre._); restoring puts both back.
- **Owed back** counts every live undone pending transfer _out of_ the pot (`potRepay` and `coverFromPot`), not only `potRepay`: Phase 5's cover is money the pot already promised. Lane engine-pots updates `potBalance`.
- **Pace.** `potTargetPace` counts each occurrence of the pot's savings lines from the current budget month (only if not settled yet) through the target month, at its planned amount. Voyage at 2026-12-10: December settled, janvier → juin = 6 × 200 € → 1 620 + 1 200 = **2 820 €**, short of 3 000 €, so _il faudrait_ 230 €. Provision: décembre (not settled, due the 28th) → juillet = 8 × 29,17 € → 116,68 + 233,36 = **350,04 €**. A **set-aside pot** (a bill line has it as `paidFromPotId`) takes its target from that bill's next occurrence from the current month (amount and month), not from its own target fields; the set-aside route still fills those fields, for a pot shown without its bill. `reachedIn` is the first month whose running projection reaches the target (_… objectif atteint en avril_).
- **Loan progress** reads the loan's bill line (`loanAccountId`): `total` = its occurrences from `startMonth` to `endMonth`; `made` = its occurrences before the current budget month plus the current one if settled; both null (bar hidden, _15 paiements restants_) when the line has no end month or its start month is the first budget month (pocket-components § Loan row: "start month unknown"). `remainingPayments = ceil(remaining ÷ payment)`; `projectedEnd` = the month of the last of those payments, counting the current month first if it isn't settled. When `projectedEnd` and `endMonth` differ by more than one month, the detail says _Au rythme actuel, le prêt finirait en [mois]._ Paid off: remaining ≤ 0 → _Remboursé_ (moving it to the archive at close is Phase 5).
- **Instalment progress** reads a bill line with `instalmentCount`: one payment per occurrence from `startMonth` to `endMonth`, each at `plannedAmount` (which now gives the last month the remainder, Task E3); paid = the settled months' actuals (ink), to pay = the planned amounts of the rest (pencil). Comptes lists instalment lines under _Prêts_ with this progress (pocket-components § Loan row, Variants).
- **Instalment route** (`POST lines/instalment`): `count` mode creates the bill line with `amount = ceil(total ÷ count)`, `instalmentTotal`, `instalmentCount`, `startMonth = firstMonth`, `endMonth = firstMonth + count − 1`, automatic on, and **no override** (the engine gives the last month its remainder); `instalmentSchedule` throwing `RangeError` → 400 `invalid` with `ERROR_MESSAGES.invalid`'s text (the dialog's preview never offers such a split). plan.md § Instalment purchase says the uneven last payment is an override; Task K2 corrects it: the schedule gives it. `payments` mode: `amount` = the most frequent payment (ties: the first), one override per month whose payment differs. Idempotent by `id` like every create.
- **Set-aside route** (`POST lines/set-aside`): in one transaction, the pot (existing, or `newPot` in the given savings account), the bill line (`paidFromPotId` = the pot, automatic on, the given frequency, `anchorMonth = billMonth`), the savings line (`potId` = the pot, `monthlyAmount` from `fromMonth`, automatic off, `savingsDueDay`), and the pot's `targetAmount`/`targetMonth` from the bill's next occurrence. The proposal shown in the form is `setAsideProposal` (Task E3): the cycle amount `setAsideMonthly(bill, N)` (N = 12, 6, 3, 2), and, when fewer than N payments fit before the bill (`monthsBetween(fromMonth, billMonth) + 1 < N`), the catch-up `setAsideMonthly(bill, months)` for that many months (_Pour être prêt en juillet : 50 € par mois pendant 7 mois_).
- **_Vérifié le_.** New column `accounts.checked_on` (`IsoDate`, null). `POST accounts/[id]/correct` sets it to today whether or not it writes an adjustment; the detail shows _Vérifié le 10 déc._ from it. Undoing a correction deletes the adjustment and leaves `checked_on`.
- **Correct balance on Android:** online through the route. Offline, a gap is queued as a `tx.upsert` of an `adjustment` computed from the phone's balance (a later sync is last write wins, as any edit); _C’est le même solde_ offline is disabled with _Disponible en ligne_, since only the route writes `checked_on`.
- **_Ajouter un prêt_** writes the loan account (kind `loan`, `startingBalance` = remaining, `startingDate` today) then its bill line (`loanAccountId`, payment, due day, end month, group Prêts by default), each with a client id, so a retry is safe. No new route.
- **Badge** on Comptes (dock, rail, sidebar): the count of live undone pending transfers. Spoken: _Comptes, 2 virements à faire_ (system-components § Badges).
- **Home banner** (priority 4): one live undone `potRepay` → _180 € à reprendre de la poche Voyage_; several → _2 virements à faire_; one of another kind (Phase 5's) → _1 virement à faire_ (new string, Task K2). _Voir_ → Comptes scrolled to _Virements à faire_. The ✕ hides it until the set of pending transfers changes.
- **Copy for the owner's review** (Task K2 adds them to 09-content): _1 virement à faire_ (the singular of _2 virements à faire_); _Virement supprimé_ (snackbar after deleting a pending transfer, with _Annuler_). Every other string the screens need is already in 09-content; a lane that finds one missing asks.
- **Fixture.** The seed already starts Prêt auto's bill line in `2024-04` and Prêt étudiant's in `2025-01` (found in Wave K), so it reproduces the design's _33 paiements sur 48_ and _23 paiements sur 36_; nothing changes.
- **Not in Phase 4:** the leftover choice and its pending transfers, and a paid-off loan or finished instalment moving to the archive at close (Phase 5, api-close); pot and loan projections in Les mois à venir (Phase 5, engine-close, which reuses `potTargetPace`'s month walk); the weekly check-in's balance step (Phase 6). Clients render a `leftoverToPot` or `coverFromPot` row (the seed has a done one) but nothing in Phase 4 creates one.

### Settled with the owner (9 December)

The owner answered the plan's open decisions; each is kept as written above:

- **A pot payment can be on any account:** wave 2c's account rule is dropped for `paidFromPotId` and stays for `potId` and `toPotId`.
- **Loan fixture:** Prêt auto starts in April 2024, Prêt étudiant in January 2025. Wave K found the seed already does.
- **Pending transfers:** undoing _C’est fait_ deletes its transfer (offline through `tx.delete`); editing and deleting a pending transfer are online only.
- **Copy approved:** _1 virement à faire_ and _Virement supprimé_.
- **Instalments:** the schedule gives the last payment its remainder, with no override; plan.md is corrected in Task K2.

### Where the carried items go

| Carried from Phase 3 (roadmap)                                                    | Goes to                                                                                                                                                         |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android Plan: blank circles for a few hundred ms after a month switch             | mobile-pot-flows, Task PF4 (it edits Plan's rows for the instalment meta)                                                                                       |
| 3 moderate Dependabot alerts on `main`                                            | orchestrator, Task K2: triage; bump in the lockfile if a patch exists, else record why not                                                                      |
| Focus on a required select after an invalid save untested                         | mobile-pot-flows, Task PF3: the instalment and set-aside screens open with _Groupe_ and _Poche_ unset, so the path can finally run on the emulator              |
| Home's pending-transfers banner                                                   | web-pot-flows (W3) and mobile-pot-flows (PF2); the other banners and hero buttons stay with Phases 5 and 6. The web still has no sync-failed banner (no queue). |
| Reopen after the 30-day purge                                                     | stays with Phase 5 (api-close), unchanged                                                                                                                       |
| Android font-size change relaunches the activity (`fontScale` in `configChanges`) | mobile-accounts, Task MA4 (a config plugin and the emulator check; the gate's APK carries it)                                                                   |

### What this phase hands on

- **Phase 5:** `potTargetPace`'s month walk for coming months' pot projections; `loanProgress.projectedEnd` for the loan milestones; creating `leftoverToPot` / `coverFromPot` rows through the transfers service (the lifecycle and screens already handle every kind); archiving a paid-off loan or a finished instalment at close; closed months' _Couvert par la poche_ line (Phase 3 copy).
- **Phase 6:** the check-in's balance step opens this phase's correct-balance sheet.

---

## Orchestrator, Wave K

### Task K1: contract changes

**Files:** `packages/db/src/schema.ts` and the generated `packages/db/drizzle/0004_*.sql`; `packages/shared/src/domain/{transfers,accounts,transactions}.ts`; `packages/shared/src/api/{transfers,routes}.ts`; `packages/shared/src/engine/{pots.ts,pots.test.ts,types.ts,index.ts}`; roadmap §2.2–2.4 and the Phase 4 card.

- [x] **Step 1:** schema: `pending_transfers.deleted_at timestamptz null`, `accounts.checked_on date null`; `pnpm db:generate`; the migration only adds nullable columns.
- [x] **Step 2:** zod: `pendingTransferSchema.deletedAt` (`timestampSchema.nullable().default(null)`), `accountSchema.checkedOn` (`isoDateSchema.nullable().default(null)`), `transactionUpsertSchema.pendingTransferId` (`idSchema.optional()`); `pendingTransferPatchSchema = { amount: positiveCentsSchema }` (domain/transfers.ts), `pendingTransferResponseSchema = { pendingTransfer }` (api/transfers.ts); routes `transfersUpdate` (PATCH `transfers/pending/:id`), `transfersDelete` (DELETE) and `transfersRestore` (POST `…/restore`), beside the existing `transfersPending` and `transfersDone`, each answering `{ pendingTransfer }`. Round-trip tests in `api/routes.test.ts` (a stored row without `deletedAt` or `checkedOn` reads them as null, so a phone's cache from before Phase 4 still loads; an upsert with `pendingTransferId` parses).
- [x] **Step 3:** engine stubs (throw `NotImplementedError`), types and `it.todo` lists, exported from `@pocket/shared`:

```ts
// engine/pots.ts (existing three keep their names; potTargetPace changes its inputs and result)
spendFromPot(available: Cents, amount: Cents): { fromPot: Cents; fromBudget: Cents }
setAsideMonthly(billAmount: Cents, months: number): Cents
potAvailable(pot: PotWithBalance): Cents
potCovered(tx: Transaction, pending: PendingTransfer[]): Cents
potTargetPace(pot: PotWithBalance, input: MonthInput, today: IsoDate): PotPace
setAsideProposal(billAmount: Cents, frequency: "every2" | "every3" | "every6" | "yearly", billMonth: MonthKey, fromMonth: MonthKey): SetAsideProposal
loanProgress(loan: Account, input: MonthInput, remaining: Cents): LoanProgress
instalmentProgress(line: Line, input: MonthInput): InstalmentProgress

// engine/types.ts
type PotPace = { monthly: Cents; months: number; targetAmount: Cents | null; targetMonth: MonthKey | null;
  projectedAtTarget: Cents | null; neededMonthly: Cents | null; reachedIn: MonthKey | null; fromBill: Id | null }
type SetAsideProposal = { cycleMonths: number; cycle: Cents; catchUp: { months: number; monthly: Cents } | null }
type LoanProgress = { lineId: Id | null; payment: Cents | null; dueDay: number | null; endMonth: MonthKey | null;
  made: number | null; total: number | null; remainingPayments: number | null; projectedEnd: MonthKey | null; paidOff: boolean }
type InstalmentProgress = { count: number; made: number; paid: Cents; toPay: Cents; lastMonth: MonthKey;
  payments: { month: MonthKey; amount: Cents; settled: boolean }[] }
```

Roadmap §2.3 is updated (`potTargetPace`'s new inputs; the four new functions).

- [x] **Step 4:** `pnpm lint`, `pnpm typecheck`, `pnpm --filter @pocket/shared test`, `pnpm --filter @pocket/db test`, `pnpm --filter @pocket/web test` (the schema-drift check sees the migration). Commit `feat: phase 4 contracts: soft-deleted pending transfers, checked balances, pending edits, pot and loan engine signatures`.

### Task K2: fixture, copy, alerts

**Files:** `packages/shared/src/fixtures/example-world.ts` (and its tests), `docs/design/09-content.md`, the messages module in `packages/shared/src/api/errors.ts` if a string is an error, `pnpm-lock.yaml` (only for a Dependabot patch).

- [x] **Step 1:** the loan start months: already `2024-04` and `2025-01` in the seed (nothing to change); `pnpm verify` green.
- [x] **Step 2:** copy: _1 virement à faire_, _Virement supprimé_ into 09-content (Decisions); plan.md § Instalment purchase: the uneven last payment comes from the schedule, not an override (Decisions); check that every string accounts.md, plan.md § Instalment and § Set-aside and patterns § Pots and pending transfers list is in 09-content (written with its real spaces), and add any that isn't, noting it in the Outcome.
- [x] **Step 3:** `gh api repos/:owner/:repo/dependabot/alerts --jq '.[] | select(.state=="open")'` (read-only; GitHub Actions stay off); for each: the package, whether Pocket ships it, the fixed version. Bump only a patch-level fix that `pnpm verify` accepts; record the rest in the Outcome.
- [x] **Step 4:** commit `chore: phase 4 fixture (loan start months), copy, dependency alerts`.

### Outcome of wave K (orchestrator, 9 December)

The owner said go on 9 December. K1 and K2 landed as planned, with these changes:

- **The two new stored fields default to null.** `pendingTransferSchema.deletedAt` and `accountSchema.checkedOn` are `.nullable().default(null)`, not plain `.nullable()`: the phone checks its cached bootstrap against `bootstrapResponseSchema` and drops a cache that doesn't parse, so without the default every phone would launch blank offline after the update until its next bootstrap. `api/transfers.test.ts` pins it (a row without either field reads them as null).
- **Names:** the PATCH body is `pendingTransferPatchSchema` (`domain/transfers.ts`); edit, delete and restore answer `pendingTransferResponseSchema = { pendingTransfer }` (`api/transfers.ts`).
- **Nothing to do on the fixture.** The seed already starts Prêt auto in `2024-04` and Prêt étudiant in `2025-01`, and `planSummary` already leaves out pot-paid bills (Phase 1). engine-pots' card is corrected (Task E2 touches `month.ts` only).
- **Copy:** _Virement supprimé_ is a § Snackbars row; _1 virement à faire_ is the month-close case of the pending-transfers banner. The audit of every string accounts.md, plan.md and patterns list found one missing: _Nouvelle poche dans [compte]_ (the set-aside pot picker), now in § Field labels. plan.md § Instalment purchase says the schedule plans the uneven last payment.
- **Dependabot** (read-only `gh api`, 3 open, all medium, none shipped to users):
  - #1 esbuild ≤ 0.24.2 (dev-server request forgery): pulled at 0.18.20 by `@esbuild-kit/core-utils`, under drizzle-kit, a dev tool. Fixed with a pnpm override to 0.25.12 (`pnpm-workspace.yaml`); `pnpm db:generate` still runs and reports no drift.
  - #2 and #3 minimatch 10.2.6 (ReDoS, escape): pulled by `@expo/fingerprint`, a build-time Expo tool. The fixes are 11.0.x, a major bump under Expo's own pin; left for Expo's next SDK patch, not overridden.
- **Migration `0004_checked_and_soft_deleted_transfers`** only adds two nullable columns (`accounts.checked_on date`, `pending_transfers.deleted_at timestamptz`): no backfill, safe on production's rows.

Also in K1: the three routes (`transfersUpdate`, `transfersDelete`, `transfersRestore`) with their rows in `api/routes.test.ts`, `transactionUpsertSchema.pendingTransferId`, the engine types (`PotPace`, `SetAsideProposal`, `LoanProgress`, `InstalmentProgress`), the eight `pots.ts` stubs with Tasks E1, E3 and E4's `it.todo`s, Task E2's in `month.test.ts`, roadmap §2.2–2.4.

CI for wave K: `pnpm verify` ✓ (frozen install, tokens, schema drift, Biome, typecheck; shared 629 passed and 48 todo, db 24, tokens 44, mobile 1029, web 961; web build; E2E 44 and 33; Android bundle). Docker and the VPS weren't touched.

---

## Lane engine-pots (wave 4a)

**Owns:** `packages/shared/src/engine/pots.ts`, `pots.test.ts`; the pot parts of `month.ts` (`committed`, `spent`) and `month.test.ts`'s Phase 4 block; `plannedAmount`'s instalment case in `schedule.ts` with its tests; `potBalance`'s owed back in `balances.ts` with its test.

**Reads:** 02-concepts § Pot, § Set-aside, § Instalment purchase, § Left to spend, § Account (loans); accounts.md § Data, § Pot detail, § Loan detail; pocket-components § Pot tile, § Loan row, § Instalment progress; plan.md § Instalment purchase, § Set-aside; this plan's Decisions (What counts in the month, Pace, Loan progress, Instalment progress).

**Interfaces:** consumes `planFor`, `plannedAmount`, `occursIn`, `isSettled`, `addMonths`, `monthsBetween`, `budgetMonthOf`, `buildMonthInput`. Produces the K1 signatures, implemented.

### Task E1: covering from a pot

- [x] **Step 1:** turn on the `it.todo`s and add: `spendFromPot(18000, 25000)` → `{ fromPot: 18000, fromBudget: 7000 }`; `spendFromPot(11668, 15000)` → `{ 11668, 3332 }`; `spendFromPot(0, 5000)` → `{ 0, 5000 }`; `potAvailable(Voyage with balance 180000, owedBack 18000)` → 162000; `potCovered`: _Billets de train_ with its `potRepay` 18000 → 18000; the repay soft-deleted → 0; a done repay of 18000 on an expense edited down to 15000 → 15000; `potBalance`'s owed back counts an undone `coverFromPot` from the pot and ignores a deleted `potRepay`.
- [x] **Step 2:** implement.

Done by the orchestrator before wave 4a (Outcome of wave 4a), so api-pots and mobile-pots-data run on real figures.

### Task E2: the month without double counting

- [x] **Step 1:** `month.test.ts` (Phase 4 block): an expense of 25000 paid from a pot whose `potRepay` is 18000 adds 7000 to `spent`; the golden figures (78565) are unchanged; a yearly bill line paid from Provision (`paidFromPotId`), settled in its month by a 35000 expense with a `potRepay` of 35000 → its part of `committed` is 0; with a repay of 30000 → 5000; not settled, planned 35000, pot available 35004 → 0; available 30000 → 5000; `lineProgress` of a spending line counts only the uncovered part.
- [x] **Step 2:** implement in `month.ts`.

### Task E3: instalments and set-asides

- [x] **Step 1:** tests: a line `{ amount: 22500, instalmentTotal: 89999, instalmentCount: 4, startMonth: "2027-01", endMonth: "2027-04" }` plans 22500 in janvier–mars and 22499 in avril; an override on that last month still wins; `instalmentProgress(Ordinateur, input at 2026-12-10)` → `{ count: 4, made: 2, paid: 60000, toPay: 60000, lastMonth: "2027-02" }` with four payments, the first two settled; `setAsideMonthly(35000, 12)` → 2917; `setAsideProposal(35000, "yearly", "2027-07", "2026-08")` → `{ cycleMonths: 12, cycle: 2917, catchUp: null }`; from `"2027-01"` → `catchUp: { months: 7, monthly: 5000 }`; `"every3"` → `cycleMonths: 3`.
- [x] **Step 2:** implement.

### Task E4: pace and loans

- [x] **Step 1:** tests on the example world at 2026-12-10: `potTargetPace(Voyage)` → `{ monthly: 20000, months: 6, targetAmount: 300000, targetMonth: "2027-06", projectedAtTarget: 282000, neededMonthly: 23000, reachedIn: null }`; with a 300 € line instead → `neededMonthly: null`, `reachedIn` the first month at or past 3 000 €; Provision → `fromBill: Assurance auto`, `targetAmount: 35000`, `targetMonth: "2027-07"`, `months: 8`, `projectedAtTarget: 35004`, `neededMonthly: null`; Épargne générale (no target) → `monthly: 10000`, the target fields null; a target month passed → `projectedAtTarget: null` (the detail then compares the balance). `loanProgress(Prêt auto, input, 324000)` → `{ payment: 21600, endMonth: "2028-03", made: 33, total: 48, remainingPayments: 15, projectedEnd: "2028-03", paidOff: false }`; Prêt étudiant (123500, December not settled) → `made: 23, total: 36, remainingPayments: 13, projectedEnd: "2027-12"`; a line starting at the first budget month → `made` and `total` null; remaining 0 → `paidOff: true`; a loan with no line → `lineId: null`, the payment fields null.
- [x] **Step 2:** implement. `pnpm --filter @pocket/shared test`. Commit `feat(shared): pots, set-asides, instalments and loans in the engine; pot-paid money counted once`.

---

## Lane pots-shared (wave 4a)

**Owns:** `packages/shared/src/ui/accounts.ts`, its test, its exports in `packages/shared/src/index.ts`; the pending-transfers case of `bannerFor` in `packages/shared/src/ui/home.ts` (that function only).

**Reads:** accounts.md (Copy, Accessibility, States), pocket-components § Pot tile, § Account row, § Loan row, § Pending transfer row, § Instalment progress; plan.md § Instalment purchase, § Set-aside (previews and _Pocket crée :_); patterns § Paid from a pot (the pencil line and the shortfall sentence); home.md § Banners; 09-content (every string named there); the existing `ui/home.ts` and `ui/month-switcher.ts` for the house style.

**Interfaces:** consumes the K1 engine types, `formatMoney`, `spokenMoney`, the date helpers. Produces, pure, with French typography in every string (4b lanes code against these names; record any change in the report):

- `potTileView(pot: PotWithBalance, pace: PotPace, accountName: string, opts: { current: MonthKey }): PotTileView` → name, account, balance, the bar `{ fill, owed, track } | null`, target line (_1 800,00 € sur 3 000 € (objectif juin)_, _(prélevé en juillet)_, _Objectif atteint_), projection line (_200 € par mois, à ce rythme 2 820 € en juin_, _… objectif atteint en avril_, _29,17 € par mois_), pending line (_180 € à reprendre_), the detail's facts (_Pour juin, il faudrait 230 € par mois_, _Objectif de juin dépassé de 120 €_, _Il manquait 300 € en juin_), the spoken label.
- `accountRowView(account: AccountWithBalance, ctx: { isDefault: boolean; potCount: number }): AccountRowView` → meta (_Compte courant, par défaut_, _Compte épargne, 3 poches_), balance, spoken label; `checkedNote(checkedOn: IsoDate | null): string | null` (_Vérifié le 10 déc._).
- `loanRowView(loan: AccountWithBalance, progress: LoanProgress, current: MonthKey): LoanRowView` → meta (_216 € par mois, fin en mars 2028_, _dernier paiement en mars_), _Reste à payer_, count line (_33 paiements sur 48_ or _15 paiements restants_, _Remboursé_), the detail's rows (_Mensualité_ _216 € le 10_, _Fin_, _Restants_ _15 paiements_) and mismatch sentence, spoken label.
- `instalmentView(progress: InstalmentProgress, lineName: string, mode: "full" | "compact", opts?: { current?: MonthKey }): InstalmentView` → _Ordinateur : 2 paiements sur 4_, segments, _Déjà payé 600,00 €_, _Reste à payer 600 €_, _Dernier paiement en février_ / _Terminé en février_, spoken label; `instalmentPreview(request)` (_4 paiements de 300 €, de novembre 2026 à février 2027_, _4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027_).
- `pendingRowView(p: PendingTransfer, names: { pot, account }, current: MonthKey): PendingRowView` → title, direction line (_De la poche Voyage vers le compte courant_ / _Du compte courant vers la poche Voyage_), age (_Depuis le 1er déc._), pencil amount, origin (_Créé par la clôture de novembre_ or the expense), spoken label, `doneMessage` (_Virement noté_), `deletedMessage` (_Virement supprimé_), the delete note for a `potRepay` (_La dépense comptera dans le budget de décembre._).
- `potPaymentLine(covered: { fromPot, fromBudget }, potName, available)` → _180 € à reprendre de la poche Voyage_ or the shortfall sentence _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._; `potOverdrawnError(potName, available)` (_La poche … contient 116,68 €._).
- `setAsideSummary(request, potName)` → the _Pocket crée :_ lines; `setAsideCatchUpText(proposal, billMonth)` (_Pour être prêt en juillet : 50 € par mois pendant 7 mois_).
- `correctPreview(current: Cents, typed: Cents)` → _Ajustement de −12,40 €_ / button label _C’est le même solde_ vs _Corriger le solde_; `correctedMessage(gap)` (_Solde corrigé : ajustement de −12,40 €_).
- `bannerFor` (home.ts): the pending-transfers text from a list of live undone transfers and pot names (Decisions, Home banner); `comptesBadge(pending: PendingTransfer[]): { count: number; spoken: string | null }`.

### Task S1: helpers

- [x] **Step 1:** tests from the seed figures above and the design's examples, one per string, including U+202F / U+00A0 placement, `−` (U+2212), and planned amounts without zero cents (`216 €`, `29,17 €`).
- [x] **Step 2:** implement; a string missing from 09-content is a contract change request. Commit `feat(shared): Comptes, pot, loan, instalment and pending transfer wording both apps share`.

---

## Lane api-pots (wave 4a)

**Owns:** `apps/web/src/server/services/transfers.ts` (new) and test, `apps/web/src/app/api/transfers/**`; in `services/transactions.ts` the pot-payment handling, `checkPots`, and the pending-transfer side of delete and restore; `services/lines.ts`' instalment and set-aside functions and `app/api/lines/{instalment,set-aside}/**`; `services/correct.ts` (`checked_on`); in `services/sync.ts` the `transfer.done` case only; in `services/months.ts` the unplanned sum's pot rule; `pots-and-accounts.test.ts`.

**Reads:** roadmap §2.4 (transfers, lines); this plan's Decisions (all of the pot, pending, instalment, set-aside and _Vérifié le_ bullets); patterns § Pots and pending transfers; the transactions and sync services (savepoints, advisory lock, `setupNotStarted`, idempotent creates); Phase 3's `due.ts` for the transfer-to-a-pot write.

**Interfaces:** consumes the engine (`spendFromPot`, `potAvailable`, `potCovered`, `instalmentSchedule`), `upsertTransaction`, `deleteTransaction`, `restoreTransaction`. Produces:

```ts
// services/transfers.ts
listPendingTransfers(db): Promise<TransfersPendingResponse> // live and undone, oldest first
markTransferDone(db, id: Id, body: PendingTransferDone, opts: { today: IsoDate; clientOpId?: Id }): Promise<TransferDoneResponse>
updatePendingTransfer(db, id: Id, body: { amount: Cents }): Promise<{ pendingTransfer: PendingTransfer }>
deletePendingTransfer(db, id: Id): Promise<{ pendingTransfer: PendingTransfer }>
restorePendingTransfer(db, id: Id): Promise<{ pendingTransfer: PendingTransfer }>
// services/lines.ts (additions)
createInstalment(db, body: InstalmentRequest): Promise<InstalmentResponse>
createSetAside(db, body: SetAsideRequest): Promise<SetAsideResponse>
```

### Task A1: paying from a pot

- [x] **Step 1:** integration tests (`createTestDb()`, `seedExampleWorld`): an expense of 25000 on Compte courant paid from Voyage (available 162000) writes one `potRepay` of 25000 with the given `pendingTransferId`, `sourceMonth` its counted month; from Provision (11668) 15000 → repay 11668; from a pot emptied first → no repay, `paidFromPotId` null; the same `PUT` twice → one repay; editing the amount up re-checks (repay follows, capped at available + its own); switching pots moves the repay; clearing the pot soft-deletes it; delete the expense → its undone repay deleted with the same `deleted_at`; restore → back, same id; a done repay survives the delete; changing the pot of an expense whose repay is done → 409; two pot payments on Provision at once (`Promise.all`, 10000 each, available 11668) → repays sum to 11668; `paidFromPotId` in another account than `accountId` is fine, an archived pot is 400; `GET months/2026-12/summary` counts only the uncovered part in `unplanned`.
- [x] **Step 2:** implement in `transactions.ts` (the pot row `for update` inside the existing write) and `months.ts`; update `pots-and-accounts.test.ts`'s case _an expense paid from a pot outside its account is a 400_ to the new rule.

### Task A2: the pending transfer's life

- [x] **Step 1:** tests: `GET transfers/pending` on the seed → _Billets de train_'s repay only (the leftover one is done); `POST …/done` `{ date: "2026-12-10", transactionId }` → a transfer Livret A/Voyage → Compte courant of 18000, `doneAt` set, Voyage's balance 162000 and owed back 0, Compte courant's balance +18000; again → 200 with the stored pair; a future date → 400 `futureDate`; deleting that transfer (`DELETE transactions/[id]`) → `doneAt` null; restoring it → done again; `PATCH` 15000 → amount 15000 and the expense counts 3000; above the expense or the available amount → 400 with `potOverdrawnError`'s text; on a done row → 409; `DELETE` → soft-deleted, the expense's `paidFromPotId` null; `restore` → both back; sync `transfer.done` → applied through the same service, idempotent by `opId`, a deleted row answered `rejected` `not_found`.
- [x] **Step 2:** implement `transfers.ts`, the routes and the sync case.

### Task A3: instalments, set-asides, checked balances

- [x] **Step 1:** tests: instalment `{ total: 89999, count: 4, firstMonth: "2027-01", dueDay: 8 }` → one bill line (amount 22500, total 89999, count 4, janvier → avril, automatic) and no override; `{ total: 200, count: 120 }` → 400 `invalid` (`instalmentSchedule` throws `RangeError`); `payments: [30000, 30000, 30000, 25000]` → amount 30000 and one override (avril 25000); the same `id` twice → one line. Set-aside (Assurance auto 35000 yearly, juillet 2027, le 30, a new pot in Livret A, 2917 from août 2026, le 28) → the pot, the bill (`paidFromPotId`), the savings line (`potId`), the pot's target 35000 / 2027-07, all or nothing (a bad group id leaves no pot). `POST accounts/[id]/correct` with the same balance → `transaction: null`, `checkedOn` today; with a gap → the adjustment and `checkedOn`.
- [x] **Step 2:** implement. `pnpm --filter @pocket/web test`. Commit `feat(web): pot payments, pending transfers, instalments, set-asides and checked balances API`.

---

## Lane mobile-pots-data (wave 4a)

**Owns:** `apps/mobile/src/data/**` (the pot and pending-transfer parts; leave the rest as Phase 3 left it).

**Reads:** patterns § Offline and sync, § Undo across the offline queue, § Pots and pending transfers; this plan's Decisions (What a pot payment writes, _C’est fait_, Undoing _C’est fait_, Correct balance on Android); `queue.ts`, `apply.ts`, `view.ts`, `month-input.ts`, Phase 3's due-op handling (the model for `transfer.done`).

**Interfaces:** consumes the engine, `api`, the queue reducer. Produces (mobile-accounts and mobile-pot-flows code against these):

```ts
// data/accounts.ts
useAccounts(): { accounts: AccountWithBalance[]; pots: (PotWithBalance & { available: Cents })[]; loans: AccountWithBalance[];
  pending: PendingTransfer[]; checkedOn: Record<Id, IsoDate | null>; state: "local" | "offline" }
// data/mutations.ts (additions)
markTransferDone(pendingId: Id, date: IsoDate): Promise<{ transactionId: Id; queuedOffline: boolean }>
undoTransferDone(transactionId: Id): Promise<void>            // the delete rules of Phase 2
updatePendingOnline(id: Id, amount: Cents): Promise<PendingTransfer>   // throws offline
deletePendingOnline(id: Id): Promise<PendingTransfer>; restorePendingOnline(id: Id): Promise<PendingTransfer>
correctBalance(accountId: Id, balance: Cents, potId?: Id): Promise<{ transactionId: Id | null; queuedOffline: boolean }>
// saveTransaction (Phase 2) gains: a pot-paid expense carries pendingTransferId (new client id, kept across edits)
```

### Task D1: the queue (pure)

- [x] **Step 1:** `queue.test.ts` additions: a `transfer.done` carries its `transactionId` and counts as that transaction's create (unsent, then undone → both gone; sent, then undone → a `tx.delete`); a second `transfer.done` for the same pending row replaces the unsent one.
- [x] **Step 2:** `apply.test.ts`: a queued pot-paid expense adds the `potRepay` of Decisions (id `pendingTransferId`, amount `spendFromPot(available, amount).fromPot`, none when 0); editing it in the queue follows; a queued delete soft-deletes its undone repay; a queued `transfer.done` adds the transfer and sets `doneAt`; a queued delete of that transfer reopens it. Implement.

### Task D2: accounts data and mutations

- [x] **Step 1:** tests with the fake API and in-memory storage: `useAccounts` on the seed's bootstrap gives the seed figures (Voyage available 162000, Livret A 620000, Prêt auto 324000, one pending); a queued 25000 Voyage expense → Voyage owed back 43000, available 137000, Compte courant −25000, Home's `spent` +0 and the badge count 2; `markTransferDone` offline queues one op and Voyage's balance drops by 18000; resent after a timeout → one row; `updatePendingOnline` offline throws without queueing; `correctBalance` offline queues an adjustment of `balance − local balance`, and with the same balance offline throws.
- [x] **Step 2:** implement. Commit `feat(mobile): pot payments, pending transfers and balances offline`.

---

## Orchestrator, between waves

Merge 4a into `phase-4` (engine-pots first). Extend `apps/web/src/server/services/offline-online.test.ts`: from a real bootstrap of the seeded database, with queued (a) a 25000 Voyage expense and (b) _C’est fait_ on _Billets de train_, the phone's pot balances, owed back, `leftToSpend` and pending list equal the server's after the sync, and fail without it. Land contract change requests in one commit. Write _Outcome of wave 4a_. Then cut 4b.

### Outcome of wave 4a (orchestrator, 9 December)

Task E1 was done by the orchestrator before the wave (`9816c12`), so api-pots and mobile-pots-data ran on real figures; the four lanes then ran in parallel (implement, review, one fix round) and were merged in plan order. Everything the reviewers left is a nit (below).

**Built:**

- **engine-pots** (E2–E4): `potCovered` in _spent_ and _committed_, the unsettled pot-paid bill counting only what its pot can't cover (two bills on one pot share it in plan order), `potTargetPace`, `setAsideMonthly`, `setAsideProposal`, `loanProgress`, `instalmentProgress`, with the seed figures of this plan.
- **pots-shared** (S1): `ui/accounts.ts`, every Comptes string with French typography; `paymentsOf` uses the singular below 2 (_1 paiement sur 48_).
- **api-pots** (A1–A3): pot payments under a pot lock (lock order everywhere: pots, the row, the pending row), the pending transfer's life (C’est fait, undo by deleting its transfer, edit, delete, restore), instalment and set-aside routes, `checked_on`. `checkPots` no longer ties a pot payment to its account (settled with the owner). A pot-paid bill logged automatically or validated gets its `potRepay` through `planBillFromPot`, the transactions service's own logic; that touched `automatic.ts` and `due.ts`, which no Phase 4 lane owned (web-pot-flows' W2 builds on them).
- **mobile-pots-data** (D1–D2): the queue and its optimistic copies (pot payments, `transfer.done`, undo), `useAccounts`, the online-only pending edits, `correctBalance` (after a sync, minus what the queue still moves).

**Decided between the waves (one commit):**

- **The engine reads pot balances, not pot history.** engine-pots found that a pot-paid bill not settled yet needs its pot's available amount, which the month's rows can't give (the server loads the month's and the week's rows; the phone holds 13 months). `PlanContext.pots` is now `PotWithBalance[]`: the server's `loadMonthInput` uses `withPotBalances`, the phone passes the bootstrap's balances moved by the queue (it stripped them before), `buildMonthInput` computes them with `potBalance`. `availableByPot` is `potAvailable` of each. Tests that funded a pot by adding rows now set its balance; the phone's test bootstrap carries the real balances instead of starting balances.
- **Instalment lines' rows come in full.** `instalmentProgress` counts a line's payments from its first month. The bootstrap now also carries every live row on a line with `instalment_count`, whatever its month (`transactionsOnInstalmentLines`); web callers pass every live row (the accounts service has them). Activity's months are unchanged: the engine decides each row's month.
- **Validate names its repay.** `dueValidateRequestSchema.pendingTransferId?` (api-pots' contract request): the server's repay takes it; the phone's queue sets it to the op's id, and its optimistic copy of a validated pot-paid bill now pays from the line's pot (it was a plain bill, so offline counted the whole bill until the sync). The _Valider_ form doesn't change the pot (api-pots' question): it is the line's; paying otherwise is an edit of the expense afterwards.
- **One month convention in `ui/accounts.ts`** (pots-shared's question): `potTileView` and `pendingRowView` take `current: MonthKey` like `loanRowView` and `instalmentView`. The lane cards above are updated.
- **Offline equals online**, extended as this plan asked: from a real bootstrap of the seeded database, a queued 250 € Voyage expense, _C’est fait_ on _Billets de train_, and Assurance auto validated from Provision give the same figures, lines, due items, pot balances and owed back, and pending list on the phone as on the server after the sync.
- The five tests left as todos until E2 merged are on (web pot payments and set-aside bills, the phone's Home after a pot payment).

**For wave 4b:** `instalmentProgress` needs every live row on its line (web: the accounts service's rows; phone: `data.transactions`); `loanProgress` and `potTargetPace` take the current month's input and read the pot from `input.pots`; the `ui/accounts.ts` view helpers take the current budget month (`budgetMonthOf(today, rules)`), never the month on screen.

**Reviewers' nits, fixed before wave 4b** (the owner asked for every gap closed first; one worktree each, test first, merged):

- **No _il faudrait_ with no month left** (`40124e4`): `potTargetPace` answered `months: 0` with the whole gap as a `neededMonthly` when the target is the current month and its savings are settled. Now null (the spec divides by the months left), `projectedAtTarget` kept; the tile shows no fact until the month has passed, then _Il manquait_.
- **One lock order** (`14e8c9b`): _C’est fait_ locks the transaction row it writes before the pending row, as deleting or restoring that transfer does (a `leftoverToPot` takes no pot lock, so the order is what keeps them apart); an upsert reviving a deleted transfer also locks the stored transfer's pot, whose pending row it closes. Both tests failed first.
- **Corrections never count an op the server may have** (`69a4819`): `queuedShift` takes off only ops that never reached the server; while one that may have (sent, no answer or a 5xx) moves the balance, the online correction is refused with _Le serveur ne répond pas. Réessaie dans un moment._ and writes nothing. `foldSent` trims `sent` only once the cache is saved; a disk that refuses the save keeps the ops replaying (the phone may then show a pending edit undone until the next bootstrap, never lose a row).

CI for wave 4a: `pnpm verify` ✓ on the merged branch (frozen install, tokens, schema drift, Biome, typecheck; shared 756 passed and 19 todo, db 24, tokens 44, mobile 1082, web 1052; web build; E2E 44 and 33; Android bundle). The comment-only edits made during the run were re-checked with `pnpm lint` and `pnpm typecheck`. Nothing pushed; Docker and the VPS untouched.

CI after the fixes (`b03a15e`): `pnpm verify` ✓ (shared 759 passed and 19 todo, db 24, tokens 44, mobile 1086, web 1054; web build; E2E 44 and 33; Android bundle). The 4a lanes' plan steps are ticked.

---

## Lane web-accounts (wave 4b)

**Owns:** `apps/web/src/app/(app)/accounts/**` (replacing the placeholder), `apps/web/src/ui/accounts/**` (new), the Comptes header's `more_vert` and the badge in `apps/web/src/ui/bars/**` and `ui/system/navigation-shell.tsx` (badge only), `apps/web/e2e/accounts.spec.ts`.

**Reads:** accounts.md (all, web layout), pocket-components § Pot tile, § Account row, § Loan row, § Pending transfer row, § Instalment progress; system-components § Badges, § Dialogs, § Lists; patterns § List-detail on web, § Confirmations and destructive actions, § Undo; the bars spec § Header, Comptes; setup's account and pot forms (`apps/web/src/app/setup/steps/`) to reuse; `apps/web/AGENTS.md`.

**Interfaces:** consumes the services (`listAccounts`, `listPots`, `listPendingTransfers`, `loadMonthInput` for pace and progress), `api.transfersDone|Update|Delete|Restore`, `api.accountsCorrect`, `api.transactionsDelete` (undo of _C’est fait_), the pots-shared helpers, the web kit. Produces `/accounts`, `/accounts/[id]`, `/accounts/pots/[id]`, `/accounts/loans/[id]`, and `/accounts#virements` (Home's _Voir_).

### Task WA1: Comptes

- [x] The page per accounts.md § Web layout: _Virements à faire_ (only when any), _Comptes_, _Poches_ (tiles full width; 72 px rows in the list-detail pane from 1200 px), _Prêts_ (loan rows, then instalment lines with their progress); list-detail from large, the detail a page below; _+ Ajouter_ (_Compte_, _Poche_, _Prêt_); header `more_vert` with _Comptes archivés_ (and _Ajouter un prêt_ when there are no loans); every state of accounts.md § States; offline read-only; the Comptes badge on the dock, rail and sidebar.

### Task WA2: details and their actions

- [x] Account detail (balance, _Corriger le solde_, _Virement_ → Add, _Dans ce compte_ with _Non attribué_, history, _Vérifié le_); pot detail (pace facts, _Changer l’épargne_ → the savings line editor, _Payer avec cette poche_ → Add with the pot set, disabled when empty, _Alimentée par_, _Sert à payer_); loan detail (_Mensualité_, _Fin_, _Restants_, the mismatch sentence, _Corriger le reste à payer_, _Modifier la mensualité_, _Paiements_); correct-balance dialog (live preview, _C’est le même solde_, snackbar with _Annuler_); pending row _C’est fait_ (pencil → ink, collapse, _Virement noté_ / _Annuler_), its detail dialog (amount editable, origin, _Supprimer_ with the note and _Virement supprimé_ / _Annuler_); new and edit dialogs for account, pot and loan; archive with _Compte archivé_ / _Annuler_; the archived list with _Désarchiver_.

### Task WA3: E2E and screenshots

- [x] `e2e/accounts.spec.ts` on the seed pinned to 2026-12-10 (a second web server with `POCKET_TODAY`, as Phase 3's Home spec): the seed figures; spend 250 € from Voyage through Add (with web-pot-flows merged, else a direct `PUT`), the tile shows _430 € à reprendre_ and the badge 2; _C’est fait_ on _Billets de train_ → Voyage 1 620,00 €, owed back 250 €, _Annuler_ back; edit a pending amount, delete it with undo; correct Compte courant to 1 469,95 € → _Solde corrigé : ajustement de −12,40 €_, undo; _C’est le même solde_ → _Vérifié le 10 déc._; axe on each. Screenshots at 375 and 1280, light and dark, plus empty pots, no loans, a reached target. Commit `feat(web): Comptes, account, pot and loan details, pending transfers and balance correction`.

---

## Lane web-pot-flows (wave 4b)

**Owns:** in `apps/web/src/ui/add/**` the entry option _Payé avec la poche…_ and its pencil line; in `apps/web/src/ui/home/**` the pending banner, the _Valider_ form's pot for a pot-paid bill, the upcoming row's pot note, and the spent sums' pot rule; `apps/web/src/ui/activity/{spent,days,detail,rows}.ts` (the pot rule and the detail's link to its pending transfer); in `apps/web/src/ui/plan/**` the instalment and set-aside dialogs, the _Ajouter_ menu items, _Mettre de côté chaque mois_ in a yearly bill's editor, the instalment meta and full progress; `apps/web/e2e/{pot-flows,plan-instalments}.spec.ts`.

**Reads:** patterns § Paid from a pot, § Pots and pending transfers (Provision); add.md § Entry options; home.md § Banners, § Upcoming row; plan.md § Instalment purchase, § Set-aside, § Fields by kind; pocket-components § Upcoming row, § Instalment progress, § Line row; activity.md § Transaction detail.

**Interfaces:** consumes `potCovered`, `spendFromPot`, `potAvailable`, `setAsideProposal`, `instalmentProgress`, the pots-shared helpers, `api.transactionsPut` (with `paidFromPotId`, `pendingTransferId`), `api.dueValidate`, `api.linesInstalment`, `api.linesSetAside`.

### Task W1: paying from a pot

- [x] Add's _Payé avec la poche…_ (menu of pots with their available amount; empty pots disabled with _La poche est vide_), the option reading _Payé avec la poche Voyage_ with the pot avatar, the pencil line live as the amount changes (`potPaymentLine`), edit mode (the pot disabled once its repay is done), `/add?pot=<id>` (from _Payer avec cette poche_); Activity: the totals and day sums count `amount − potCovered`, the detail shows _Payé avec la poche Voyage_ and a link to its pending transfer. Unit tests on the sums and the draft.

### Task W2: pot-paid bills and the banner

- [x] Home: the upcoming row of a pot-paid bill shows _Payé avec la poche Provision assurance auto_; _Valider_ for it has the pot set and the shortfall line; Home's spent and _Hors plan_ count the uncovered part; the pending banner (`bannerFor`) with _Voir_ → `/accounts#virements` and ✕.

### Task W3: instalments and set-asides in Plan

- [x] _Ajouter_ menu: _Paiement en plusieurs fois_ and _Provision_ open their dialogs (plan.md, the previews from pots-shared, _Nombre de mois_ / _Chaque paiement_ segmented, the catch-up choice); a yearly bill's editor offers _Mettre de côté chaque mois_ (the set-aside dialog prefilled); Plan rows of an instalment line show _2 paiements sur 4_, its editor the full progress.
- [x] E2E: pay 150 € from Provision → the shortfall sentence, the month counts 33,32 €; validate a pot-paid bill; the banner's _Voir_; create _Ordinateur_ 899,99 € in 4 from janvier → avril plans 224,99 €; create the Assurance auto set-aside → three objects and _29,17 € par mois_; axe. Screenshots of the dialogs at 375 and 1280. Commit `feat(web): pay from a pot, pot-paid bills, the pending banner, instalments and set-asides`.

---

## Lane mobile-accounts (wave 4b)

**Owns:** `apps/mobile/src/app/(tabs)/accounts.tsx`, `apps/mobile/src/app/{accounts,pots,loans}/**` (new), `apps/mobile/src/ui/accounts/**` (new), the Comptes header's `more_vert` in `ui/pocket/Placeholder.tsx` (or its replacement) and the badge in `apps/mobile/src/ui/bars/Dock.tsx`; the `fontScale` config plugin (`apps/mobile/plugins/**`, `app.json`'s plugin entry).

**Reads:** as web-accounts, Android sections; bottom sheets in system-components; patterns § Offline and sync; 06-motion-haptics (`CONFIRM`, pencil → ink); the bars plan (dock, header, `BottomChrome`); `apps/mobile/AGENTS.md`; setup's account and pot steps (`apps/mobile/src/ui/setup/`) to reuse.

**Interfaces:** consumes `useAccounts`, `markTransferDone` / `undoTransferDone`, `updatePendingOnline`, `deletePendingOnline` / `restorePendingOnline`, `correctBalance`, `useMonthFigures` (pace and progress inputs), the pots-shared helpers, the snackbar host. Produces the Comptes tab, `/accounts/[id]`, `/pots/[id]`, `/loans/[id]`, `/accounts/new?type=…`, `/pots/new`, `…/edit`.

### Task MA1: Comptes

- [x] The tab per accounts.md § Android layout under the bars' Comptes header (`more_vert`: _Comptes archivés_, _Ajouter un prêt_ when none), pending rows, account rows, pot tiles (pocket cards), loan and instalment rows, every state, offline (balances include the queue); the dock badge with its spoken count; Home's _Voir_ lands scrolled to _Virements à faire_.

### Task MA2: details, sheets, forms

- [x] Account, pot and loan details per accounts.md (small `TopAppBar`, overflow); correct-balance sheet (no _Annuler_; offline rules from Decisions); _C’est fait_ (`CONFIRM`, outline dashed → solid, collapse, snackbar with _Annuler_), offline queued; the pending detail sheet (edit, delete with undo; online only, _Disponible en ligne_ offline); new and edit forms; archive and the archived list.

### Task MA3: emulator

- [x] Lock. Seeded lane database, server and app pinned to 2026-12-10: Comptes equals the web's figures; airplane mode on, _C’est fait_ on _Billets de train_ → Voyage 1 620,00 €, the badge clears, _Annuler_ then again; airplane mode off, one sync, the server agrees; TalkBack on a pot tile and a pending row (custom actions). Screenshots light and dark, 360 dp, 200 %.

### Task MA4: font size without a relaunch

- [x] A config plugin adding `fontScale` (and `density` only if the emulator shows it's needed) to the main activity's `android:configChanges`; a unit test on the plugin's manifest output; on the emulator (lock, a dev build rebuilt with `npx expo run:android`), go 100 % → 200 % → 100 % with a sheet open and an amount typed: no relaunch, no "mounted twice" warning, the dock label cap and the two-row Accueil header follow the scale. Commit `feat(mobile): Comptes, account, pot and loan details, pending transfers offline; font size changes in place`.

---

## Lane mobile-pot-flows (wave 4b)

**Owns:** in `apps/mobile/src/ui/add/**` and `app/add.tsx` the pot entry option and its line; in `apps/mobile/src/ui/home/**` the pending banner, the _Valider_ sheet's pot, the upcoming row's pot note, and `home-model.ts`' pot rule; in `apps/mobile/src/ui/activity/**` the sums' pot rule and the transaction screen's pot link; `apps/mobile/src/app/plan/{instalment,set-aside}/**` (new) and `apps/mobile/src/ui/plan/**` (the _Ajouter_ items, _Mettre de côté chaque mois_, the instalment meta and progress, and the month-switch icons fix).

**Reads:** as web-pot-flows, Android sections; Phase 3's mobile Add and Home code; plan.md § Android.

**Interfaces:** consumes `saveTransaction` (with the pot), `useAccounts` (available amounts), `validateDue`, `api.linesInstalment`, `api.linesSetAside` (online only), the engine, the pots-shared helpers.

### Task PF1: paying from a pot

- [x] Add's _Payé avec la poche…_ sheet (pots with their available amount, empty ones disabled), the option chip, the pencil line live, edit mode rules, `pocket://ajouter?pot=<id>` from _Payer avec cette poche_; works offline (queued with its `pendingTransferId`); Activity's sums count the uncovered part; the transaction screen shows the pot and opens its pending transfer. Tests on the draft and the sums.

### Task PF2: pot-paid bills and the banner

- [x] Home's upcoming row note, the _Valider_ sheet with the pot set and its shortfall line, Home's spent through the pot rule, the pending banner with _Voir_ and ✕.

### Task PF3: instalments and set-asides

- [x] `/plan/instalment/new` and `/plan/set-aside/new` (full screens, `close`, _Enregistrer_ pinned), online only (_Disponible en ligne_ offline); _Groupe_ and _Poche_ start unset, so an invalid save scrolls and sends TalkBack focus to the first unset select (the carried check: run it on the emulator); Plan's _Ajouter_ items and a yearly bill's _Mettre de côté chaque mois_; the instalment meta and the editor's full progress.

### Task PF4: Plan's icons after a month switch, and the emulator

- [x] Reproduce the blank group icons, chevrons and ⋮ for a few hundred ms after a month switch on Plan (record frames), find the cause (icon font or Compose host remount), fix it, test what can be tested.
- [x] Lock. Pinned seed: pay 250 € from Voyage offline → Home's figures unchanged by the covered part, the badge 2; pay 150 € from Provision → the shortfall line and 33,32 € in the month; create an instalment and a set-aside online; sync, the server agrees. Screenshots light and dark. Commit `feat(mobile): pay from a pot, pot-paid bills, the pending banner, instalments and set-asides`.

---

### Outcome of wave 4b (orchestrator, 9 December)

**Built** (four lanes, each implemented, reviewed and fixed once; merged `4b4a2f4`, `1f669f8`, `1460f87`, `da5e978`; the only conflict, `playwright.config.ts`, kept both lanes' specs):

- web-accounts: Comptes (`/accounts`, pending transfers at `#virements`, accounts, pots, loans), the account, pot and loan details with _Corriger le solde_, _C’est fait_ and its undo, the pending row's edit and delete, the header's `more_vert` and the badge; `e2e/accounts.spec.ts`.
- web-pot-flows: _Payé avec la poche…_ in Add, pot-paid bills on Home (_Valider_ shows the line's pot, the upcoming row's pot note), the pending banner, the spent sums' pot rule, the transaction detail's link to its pending transfer, instalments and set-asides in Plan.
- mobile-accounts: the same Comptes screens on the phone, offline _C’est fait_ and its undo, the `fontScale` config plugin (font size changes without a relaunch, checked 100 → 200 → 100 % with a sheet open).
- mobile-pot-flows: the same pot flows on the phone, full-screen instalment and set-aside forms (online only), Plan's icons after a month switch.

**Reviewers' findings, fixed after the merge** (one worktree each, test first, merged):

- **Set-asides** (`233b50b`): the phone counted a bill still due this month twice (the archived line still plans its month); it now starts at the next occurrence, as the web did. _À partir de_ follows _Mois_ so a yearly bill saves exactly twelve payments (29,17 € × 12 = 350,04 €), not thirteen. A bill past its `endMonth` no longer offers _Mettre de côté chaque mois_. Contract: `setAsideRequestSchema` takes the client's `billId`, `savingsLineId` and `replacesLineId`; `POST lines/set-aside` is idempotent on them (201, then 200 with the stored set-aside) and archives the replaced bill in the same transaction, so both apps dropped their second request. After an answer that may have been lost, the form locks and a retry resends the same body.
- **Loans** (`8701fdd`): `loanProgress` also reads the start as unknown when the bill line starts in the month Pocket learnt of the loan (`budgetMonthOf(loan.startingDate)`): a loan added from Comptes shows _125 paiements restants_, no bar, on both apps (the web-only wrapper is gone; pocket-components § Loan row updated). A loan's _Jusqu’à_ reaches 360 months (setup and Comptes, web and phone); Plan's line editor keeps a stored month outside its range.
- **Phone at large font sizes** (`5e29c43`): account, loan, instalment and pending rows get the pot tile's layout (the name keeps 88 dp × scale, the amount wraps under it); Accueil's hero summary row wraps instead of clipping; Add's _Plus d’options_ sheet is full width (`matchContents` vertical only, as every other sheet); Comptes after a failed first load with no cache shows the error and _Réessayer_, not a skeleton forever. The phone now has component tests (`src/test/native-host.tsx`, `react-dom/server`). Emulator at 360 dp, 100 and 200 %: names whole, amounts under them, sheet symmetric.
- **E2E race** (`5c6301d`): axe could measure Home's banner mid-fade (it mounts after hydration); `expectAccessible` now waits until two frames start no animation (6 of 6 after, 1 failure in 3 before).

**Not done at the merge (closed in the Gate below):** MA3's TalkBack check (a pot tile's one focus stop and _Voir le virement à faire_; the pending row's _C’est fait_ as its own focus stop and custom action). adb input skips TalkBack and the image has no root: it needs real touch (the owner, or screen control of the emulator window).

**Follow-ups at the merge (closed in the Gate below):** in Add's _Plus d’options_ sheet the shared `Switch` row for _Payé avec la poche…_ pushes its switch past the edge and `SelectField` clips _Compte pour décembre_; Add's mode buttons ellipsize (before this phase); accessibility § Text size asks for the amount under the label from 130 %, which `PlanLineRow` does and the Comptes rows (from the tile's rule) don't.

CI for wave 4b (`1d211d5`): `pnpm verify` ✓ (shared 765 passed and 19 todo, db 24, tokens 44, mobile 1195, web 1154; web build; E2E 44 and 46; Android bundle).

### Gate (orchestrator, 9 December)

The owner asked to close everything still open, then ship. Each fix below was made test first in its own worktree and merged into `phase-4`.

**Closed before the ship:**

- **Phone at large font sizes** (`a2fc5ea`, `be3c180`, `310d64e`): the shared `Switch` row and `FieldFrame`/`SelectField` wrap instead of pushing the switch or chevron off screen; _Plus d’options_ scrolls its fields; segmented buttons never cut a label (the check is dropped when it doesn't fit, so Add reads _Dépense_ whole on a 360 dp phone; from 130 % they stack); Comptes rows, the pot tile, pot pickers and Plan's summary put the amount under the name from 130 % (`ui/font-scale.ts` `stacksAt`, which compares to the hundredth: Android reports 130 % as 1.2999999523); the description field is multi-line and its placeholder is never cut.
- **Web Comptes** (`7edf9d6`): each transfer in a history names where it went (the savings line, _reste de [mois]_, or the pot); a labelled _+ Ajouter ▾_ menu; a `more_vert` on account rows (_Corriger le solde_, _Archiver_); names wrap at 375; the loan's _automatique_ with its ↯. Decided: Comptes at 1280 with nothing selected keeps one column (no totals pane; patterns.md § List-detail updated); same-day rows keep Activity's newest-first order rather than the drawing's.
- **Phone history** (`9982240`): the same transfer rule, now one function in `@pocket/shared` (`transferHistoryText`) used by both apps; history titles wrap (Activity's rows keep their one line, per 03-typography).

**Checks:**

- Web screenshots of Comptes and the account, pot and loan details at 375 and 1280, light and dark, reviewed by a subagent: every seed figure right, no blocking issue; its six minor findings are the web fixes above.
- Emulator, by a subagent on the merged fixes, seed pinned to 10 December: Comptes equals the web; airplane mode on, 250 € from Voyage (Compte courant 1 232,35 €, 430 € à reprendre, badge 2, Home's banner _2 virements à faire_, left to spend unchanged at 785,65 €), then _C’est fait_ on the 180 € (Compte courant 1 412,35 €, Livret A 6 020,00 €, Voyage 1 620,00 €, badge 1); airplane mode off, one `POST /api/sync` (200), the server equals the phone; font 100 → 200 → 100 % live, same process, a sheet open and 42 € typed kept; at 360 dp the fixes above.
- **TalkBack** (TalkBack 17, real touches through the emulator console, speech read from _Display speech output_): the Voyage tile is one focus stop, speaks its balance, target, pace and _250 euros à reprendre_, and its Actions menu lists _Voir le virement à faire_ (it opens the transfer's sheet); the pending row is one stop with _C’est fait_ in its Actions menu, and _C’est fait_ is also its own focus stop.
- Screenshots: the session scratchpad's `gate-web/`, `gate-web-fix/`, `fix-4b/`, `fix-4c/`, `gate-emu/`.
- **CI:** `pnpm verify --docker` ✓ in a clean worktree at `feca009` (shared 772 passed and 19 todo, db 24, tokens 44, mobile 1253, web 1167; web build; E2E 44 and 46; Android bundle; both production images built, migrated on a throwaway Postgres, `/api/health` ok).

### Shipped (9 December, on the owner's word: "Close everything that's still open then proceed to fully deploy")

**Merged:** `phase-4` was pushed, and `main` was fast-forwarded to `1c254dd` (the gate's CI ran on `feca009`; only this plan changed since).

**Deployed** (9 December, 22:21 Paris):

- **Before:** production ran `030d73b`. A standalone backup was taken first (`/opt/pocket-backups/pocket-20261209-212030.sql.gz`) with 10 transactions, 6 lines, 3 accounts, 1 pot, 0 pending transfers, 13 `sync_ops` and 4 migrations.
- **Deploy of `1c254dd`:** `deploy/deploy.sh` tagged the running images `:previous`, built, took its own backup (`pocket-20261209-212142.sql.gz`), migrated (`0004_checked_and_soft_deleted_transfers`: nullable columns only) and recreated the web container healthy; `/api/health` reports `{"status":"ok","db":"ok","version":"1c254dd"}`.
- **After:** 5 migrations; the row counts are unchanged. `/`, `/plan`, `/activity`, `/add`, `/accounts`, `/subscriptions`, `/api/bootstrap`, `/api/accounts`, `/api/pots`, `/api/transfers/pending` and `/api/months/2026-12/summary` answer 200; the bootstrap carries the pot with its balance and owed back (Vacances 2026, 0 and 0). The web logs show no errors. To roll back, retag `pocket-web:previous` and `pocket-migrate:previous` (deploy/README.md, Rollback).

**APK:** built from `1c254dd` by `deploy/publish-apk.sh` in a clean worktree with no `apps/mobile/.env` (45 MB), published at `https://pocket.matthieu-mnz.fr/pocket.apk` (200, `application/vnd.android.package-archive`); the served file's SHA-256 matches the build (`5e99126dbc10a7cd…`). Its bundle's API host is `https://pocket.matthieu-mnz.fr`; the only `localhost:8081` string is Expo's dev-server fallback (`expo/build/utils/getDevServer.native.js`). It carries the `fontScale` config change.

**Owner gate, checked in production after the ship** (the owner asked the session to do it): the trip fund is the owner's _Vacances 2026_ (Compte épargne, target 500 € in juin 2027, balance 0, no savings line yet). Comptes shows _0,00 € sur 500 € (objectif juin)_ and its spoken label; the pot detail shows _Pour juin, il faudrait 72 € par mois_ (50 000 ÷ 7 months, rounded up to the euro: right). **Loans: still open.** Production has no loan account, and the session doesn't enter figures it doesn't know (no test data in production): the gate's loans need the owner's real loans (name, what's left to pay, the monthly payment, its day, the end month), or the owner's word that there are none.

**Moved to the roadmap** (Phase 5, _Carried from Phase 4_): the two medium Dependabot alerts (`minimatch`, through `pnpm-lock.yaml`); a font-size change made right after a live display-size change waits for a relaunch (seen on the emulator only).

**Cleaned up:** the four 4b lane worktrees with `lane.sh rm` (their databases dropped), every workflow and agent worktree of waves 4a and 4b, the scratch CI worktree, and the fix agents' databases (`pocket_fix_m4b`, `pocket_fix_m4c`, `pocket_gate_m4`). No Phase 4 server, Metro, `adb reverse`, emulator lock or TalkBack setting is left.

**Closed** (9 December, on the owner's word: "Fully ship the app and close off phase 4 accordingly"): Phase 4 is done. Production runs `1c254dd` with its APK; `main` is ahead only by this plan and the roadmap. Every task box in this plan is ticked, and every finding from the waves and the gate is fixed or moved to the roadmap. The owner gate stays open the way Phases 1 to 3 left theirs: the trip fund is checked, and the loans wait for the owner to enter real ones (or say there are none). It is on the roadmap under Phase 5, _Carried from Phase 4_, so a later session checks it once they're in. `phase-4` stays, locally and on origin.

## Orchestrator, after wave 4b

Merge, `pnpm verify --docker` in a clean worktree, the gate checks above (emulator and web screenshots one at a time, by a subagent that returns a verdict), _Outcome of wave 4b_ and _Gate_ sections, then ask the owner before pushing, merging into `main`, deploying (backup first: migration `0004` only adds nullable columns, but the backup comes first anyway) and publishing the APK. After the ship, the roadmap's gate needs the owner's real trip fund and loans in production.
