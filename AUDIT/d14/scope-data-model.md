# D14 scope: data-model

Read-only scoping brief from 18 Dec (fresh agent). Check against the code before relying on a line.

## Data-model brief for D14 (read-only scoping, `polish-audit`)

### Where the data lives

- **The data is the local record store, not Postgres.** Each record kind has a zod schema in `packages/shared/src/local/records.ts` (`recordSchemas`, `RECORD_VERSION`, `parseRecord`), with kinds listed in `packages/shared/src/local/types.ts` (`RECORD_KINDS`). Domain schemas live in `packages/shared/src/domain/*.ts`. Writes are commands in `packages/shared/src/commands/*.ts`; figures come from `packages/shared/src/engine/*.ts` and `packages/shared/src/views/*.ts`.
- **The local stores need no migration.** Web IndexedDB (`apps/web/src/local/adapter.ts`) and Android SQLite (`apps/mobile/src/data/local-store/sqlite-adapter.ts`) both store opaque journal, outbox, quarantine and snapshot rows, the same for every kind.
  - A change to `RECORD_KINDS` or `RECORD_VERSION` changes `recordVersionsKey()`. The sealed snapshot is then rebuilt from the journal automatically.
- **The server only stores ciphertext** (`sync_records` and related tables in `packages/db/src/schema.ts`).
  - The 14 plaintext domain tables are legacy: read-only, writes answer 410, and they will be dropped (design §11; the drop migration is not written yet).
  - **So no Drizzle migration is needed for any D14 change.** The only server-side edit is the type test `packages/db/src/schema.test.ts:80-85`: its `Omit<Line, …>` must list any new line field, as it does today for `renewalReminder` and the other bill fields.
  - "Backup at deploy" is still the ship rule.
- **The schema rule** (design §7.6, header of `records.ts`): fields are only added, with defaults, never renamed. A breaking change bumps the kind's `RECORD_VERSION` and ships a data migration command.
  - `parseRecord` quarantines an unknown kind or a higher `v` as `version`. It never drops them, and the app shows its quarantine line.
  - An older `v` parses with today's schema.
- **Main risk for every change below (old apps):** zod objects strip unknown keys, and merging is last-write-wins per record.
  - An outdated APK reads a new field, drops it, and if it then rewrites that record, the field is lost for every device.
  - Web is always current (served by the server), so the only exposure is a stale APK.
  - Mitigation: ship web and APK together and prompt the APK update.
  - Accepted precedent: `renewalReminder`, `previousPrice`, `priceChangedOn` and `stoppedDebit` on `lineSchema`.
- **Export (backup file):** `exportJsonSchema` in `packages/shared/src/api/export.ts` (version 1) reuses the domain schemas. New fields on existing kinds are carried automatically; a new kind needs a `.default([])` array there.
  - `legacy:import` (the rollback to the plaintext tables) silently loses all new fields. That is acceptable, but it should be written down.

---

### 1. Clôture: a closed month stores its two amounts

**Lock** (README, cloture-point › Clôture):

- "Sharing": − and + send part of the leftover to the pot, by 10 €, and the rest goes to the next month with its amount.
- "A month that went over": the pots go down instead. A pot gives what it has, and the rest comes off the next month.
- So the two amounts are **the part to (or from) the pot** and **the part carried into the next month**.

**What exists:**

- `monthCloseSchema` (`domain/months.ts:176-196`) has `leftoverChoice: {kind:"pot",potId} | {kind:"carry"}`, all or nothing.
- `writeLeftover` (`commands/close.ts:186-266`) writes the effects:
  - a `pendingTransfer`: `leftoverToPot` or `coverFromPot`, with the amount;
  - and/or a `carriedEntry` with `reason:"leftover"` and id `idFor("carriedEntry",[month,"leftover"])`.
- A partial split already exists only when a pot can't cover a month that went over.

**Contract** (`domain/months.ts`, which feeds `api/close.ts` `closeRequestSchema`):

- `leftoverChoiceSchema` pot variant: add `amount: centsSchema.optional()`.
  - It is the pot share: positive means to the pot, negative means covered from it.
  - Absent means the whole remainder, which is how every existing close reads.
  - Validate that it is a multiple of 1000 only in the UI; the command takes any cents.
  - The command checks `0 < |amount| ≤ |remaining|` with the same sign. For a negative amount it also checks `|amount| ≤ potAvailable`, as today.
- `monthCloseSchema`: add `leftoverSplit: z.object({ pot: centsSchema, nextMonth: centsSchema }).nullable().default(null)`.
  - This is the stored "two amounts", frozen at close, with `pot + nextMonth === remaining`.
  - Null on old closes. Derive it with a shared helper `leftoverSplitOf(close, pendingTransfers, carried)`, from the leftover transfer plus the leftover carry, else from the choice.

**Command** (`commands/close.ts`):

- `writeLeftover` puts `amount` in the transfer and `keep(remaining − amount)` for the rest.
- `month.close` writes `leftoverSplit`.
- `month.reopen` keeps its current undo. The carry is removed and an undone transfer is tombstoned, so nothing new is needed there.

**Consumers to switch to the split:**

- `engine/reports.ts` `sentToPot` (lines 186-203). Its fallback today assumes the whole leftover went to the pot; Rapports' yellow column needs the real figure.
- `ui/objects/figure.ts` `outcomeOf` (~121).
- `export/index.ts` (~159): the CSV "Gardé" / "Poche X" column becomes, for example, "Poche X 80,00 ; gardé 46,40".
- `views/close.ts` (~218).
- Web: `apps/web/src/ui/close/close-view.ts` (442, 578), `close-screen.tsx` (297-322), `leftover-choice.tsx`.
- Android: `apps/mobile/src/ui/close/close-model.ts` (594, 758), `apps/mobile/src/ui/home/store-writes.ts:225`.

**Old clients:** the figures stay correct, because engines read the `carriedEntry` and `pendingTransfer` records, not the choice.

- An old APK drops `amount` and `leftoverSplit` when it parses them, and only rewrites a close by reopening it (which needs to be online).
- The new helper re-derives the split from the effects records, so nothing is lost for the figures.

**Tests:**

- `commands/close.test.ts`: split to a pot; split of a month that went over with a pot covering less; amount equal to the remainder (same as today); refusal when the sign is wrong or the amount is too big; reopen then close again with a different split.
- `engine/reports.test.ts`: `sentToPot` with a split.
- `export/index.test.ts`.
- `records.test.ts`: an old close without the fields parses with `leftoverSplit:null`.

---

### 2. Point de la semaine: _Laisser hors plan_ remembered

**Lock:** "_Laisser hors plan_ is remembered, so the purchase isn't asked about again." So it is remembered **per transaction**, not per week.

- A purchase can come back in a later check-in, on another device, or in a week that spans two months.
- Choosing a line already persists: it writes `lineId` on the transaction.

**What exists:**

- `checkInSchema` (`domain/habits.ts`): `{week, doneAt}`, one record per week, with `doneAt` required.
- `weekReview` (`engine/checkin.ts:113`) lists every live expense with no line in the week as `unplanned`.

**Recommended: a new record kind `unplannedKept`.**

- Schema: `{...rowFields, transactionId: idSchema}`, with id `idFor("unplannedKept",[transactionId])` (idempotent across devices). Undo writes a tombstone.
- Why a separate kind and not a field on the transaction:
  - It avoids last-write-wins clashes with edits made to the same transaction on another device.
  - It avoids firing the closed-month edit log (`closedMonthEditWrites` in `commands/transactions.ts:837,891`) when the week reaches into a closed month.
  - Old APKs quarantine it harmlessly as `version`, and keep asking until they update.
- Files to touch:
  - `local/types.ts` `RECORD_KINDS`;
  - `local/records.ts` (schema plus `RECORD_VERSION: 1`);
  - `packages/shared/scripts/gen-crypto-vectors.ts:131` (it copies `RECORD_KINDS`; a test checks they agree; regenerate the vectors);
  - `api/export.ts` (`unplannedKept: z.array(...).default([])`) and `export/index.ts` (JSON only);
  - `commands/types.ts`: new commands `unplanned.keep` and its undo, in `commands/checkin.ts`.
- Engine: `weekReview` takes the kept ids and filters `unplanned`. Callers to update:
  - `views/checkin.ts:118,164`;
  - Home's slip and check-in banner count;
  - legacy `apps/web/src/server/services/checkin.ts`, which gets an empty set.
- **Alternative, if a new kind is too costly:** `keptUnplannedAt: timestampSchema.nullable().default(null)` on `transactionSchema`.
  - Then the transaction write path must skip the closed-month edit log when only this field changes.

**Related, not data-model:** the lock removes _Terminer_. The check-in is done after the last slip, and _Plus tard_ on the balance also finishes it. That still writes `checkIn.done`, so its schema is unchanged.

**Tests:**

- engine `checkin.test.ts`: a kept purchase is not listed, and is listed again after undo;
- command tests, including idempotence across two devices;
- `local/convergence.test.ts`: two devices keep the same purchase;
- `records.test.ts`: the new kind round-trips;
- `export/index.test.ts`.

---

### 3. Per-line icon (optional, defaults to the group's)

**What exists:**

- `groupSchema.icon` is a Material Symbols name, validated against `isGroupIcon` (`ui/group-icons.ts:171`).
- Pickers: web `apps/web/src/ui/plan/icon-picker.tsx`; Android `apps/mobile/src/ui/plan/IconGrid.tsx`.

**Contract** (`domain/lines.ts`):

- Add `icon: z.string().refine(hasNoNul, NO_NUL).min(1).nullable().default(null)` to `lineSchema`, with null meaning the group's icon.
- Add it to `lineCreateSchema` (`.default(null)`) and `linePatchSchema`.
- Put it outside `lineFields`, or update the `schema.test.ts` `Omit` list. The legacy table has no column.
- `line.create` and `line.patch` (`commands/lines.ts`, ~227) refuse an icon that fails `isGroupIcon`. Check that `scopedAmount`, which builds a successor line, copies `icon`.
- New helper `lineIcon(line, group) = line.icon ?? group.icon` in `ui/group-icons.ts`.
- `export/index.ts` CSV lines: add an icon column through `groupIconLabel`.

**UI:** the editor picker goes in web `ui/plan/line-editor.tsx` / `line-form.ts` and Android `LineFields.tsx` / `line-form.ts` / `LineEditorScreen.tsx`, with a "Celle du groupe" choice. Every tile that shows a line's icon switches to `lineIcon`:

- web: `pocket/home-line-row.tsx`, `home/home-view.ts`, `activity/rows.ts`, `activity/row-avatar.tsx`, `activity/detail.ts`, `close/close-table.tsx`, `close/close-view.ts`, `plan/plan-bars.tsx`, `plan/archived-lines.tsx`, `ahead/ahead-content.tsx`, `add/line-picker.tsx`, `add/what-rows.ts`, `objects/ticket.tsx`, `objects/spending-bar.tsx`, `subscriptions/subscriptions-screen.tsx`;
- the Android equivalents.

**Old clients:** an outdated APK shows the group's icon, and if it edits the line, the icon is wiped.

**Tests:** `domain.test.ts` (old line parses with `icon:null`; bad icon refused); `commands/lines.test.ts` (create, patch, clear, scoped successor keeps it); `lineIcon` fallback.

---

### 4. The surprises line (Rapports' _Prévoir_ on _Achats ponctuels_)

**Lock and D14.3:**

- _Prévoir_ creates a line, from the next month, at the monthly average of unplanned spending, rounded up, with − and +, and it can be undone.
- Purchases outside the plan count in it, so _Reste à dépenser_ starts lower every month.
- Nothing is built yet: no Rapports "unplanned habits" engine and no _Prévoir_ command (grep finds no "Achats ponctuels" in code).

**A flag is needed.** Without one, an ordinary spending line keeps its full `remaining` (`engine/month.ts:252`). Hors plan purchases also lower `left` (the loose rows, ~318), so the forecast would count them twice.

**Contract** (`domain/lines.ts`):

- Add `catchesUnplanned: z.boolean().default(false)` to `lineSchema`, `lineCreateSchema` and `linePatchSchema`, outside `lineFields` or listed in the `schema.test.ts` `Omit`. A `role: z.enum(["surprises"]).nullable().default(null)` would also work.
- Rules, in `checkLineRules` and the commands:
  - only `kind:"spending"`, `frequency:"monthly"`, `rollover:false`;
  - at most one live line with the flag. `line.create` answers conflict, or _Prévoir_ patches the amount of the existing line.

**Engine:** transactions keep `lineId:null`, so they stay _Hors plan_ in Activité, Rapports' bar and Point's slips, and there is no transaction migration.

- `engine/month.ts` `monthParts` / `leftToSpend`: for the flagged line, `remaining = max(0, total − (counted + looseExpenseNet))`, where `looseExpenseNet` is expenses − refunds with no line in the month.
- `spent` is unchanged, so `leftToSpend` and the close's leftover are unchanged. Only `forecast`, `perDay` and `leftThisWeek` move.
- Projections need no change: `engine/projection.ts` future margins already subtract the planned amount.
- `projection.ts` cells (~575-613) and `closedCells`: show hors plan against this line, or leave it to the views. Keep `snapshot.unplanned` as it is.
- The close snapshot is unchanged. Clôture's "Novembre en détail" and Plan's bar must not add the line's actual and hors plan twice: views read the flagged line's actual as the hors plan total.
- Point: "raises _Reste à dépenser_ by what that line still had planned" must come from the engine's delta, because moving a purchase out of hors plan now also frees room in the surprises line.

**Rapports engine:** new `engine/reports.ts` functions:

- recurring unplanned: same name in at least 3 closed months and 60 % of them;
- `Achats ponctuels`: the monthly average of the rest, as integer cents, rounded up to whole euros.

**Commands:**

- _Prévoir_ is `line.create`, with `startMonth = next month` and `catchesUnplanned:true` only for _Achats ponctuels_. Recurring items create ordinary spending lines.
- Undo deletes the line, or archives it once it has history.
- A Rapports group is needed for the new line. Picking or creating it is a lane decision; it is not in the lock.

**Old clients:** an outdated APK treats the flagged line as ordinary, so its _Reste à dépenser_ is lower than web's (double count) until it updates. If it edits the line, the flag is erased for everyone.

- An alternative that keeps the flag safe from old edits to the line is `settings.surprisesLineId` with `.default(null)`. Old settings edits would then clear it instead.

**Tests:**

- `engine/month.test.ts`: the forecast starts lower by the plan; hors plan up to the plan doesn't move it; beyond the plan it lowers it; refunds; the line's own rows.
- The close leftover is unchanged with and without the flag.
- Check-in delta.
- Rules: second flagged line refused; weekly or rollover refused.
- The reports engine on `fixtures/synthetic-year.ts`.
- Old line parses with `false`.

---

### Risks and order of work

1. Edit `records.ts` and `types.ts` first, since every lane depends on them. Regenerate the crypto vectors whenever `RECORD_KINDS` changes.
2. A stale APK erasing new fields applies to items 1, 3 and 4. It is a release-ordering risk: ship both apps together, and put it in the ship notes.
3. Every amount stays in integer cents (`money.ts`). Round the surprises average up to a whole euro in cents, and step the split by 1000 cents.
4. Docs to update: `docs/design/screens/month-close.md`, `weekly-check-in.md`, `reports.md`, `plan.md` (line fields), `docs/spec/02-concepts.md` (the surprises line in "left to spend"), and `04-v1-scope.md` (Rapports on Android).
5. Gates: `pnpm verify`; the shared, web and mobile vitest suites; `packages/db` `schema.test.ts`.
