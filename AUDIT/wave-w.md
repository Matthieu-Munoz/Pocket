# Wave W: what the fresh verifiers left open

The fresh verifiers re-audited the ledger and the emulator on 13ef0ca6 (results in the scratchpad, `verify-results.json`). These are the items they found still open, plus new defects. Each lane owns the files named here. Work test first. Every touched UI file needs a cumulative receipt (`pnpm motion:record`).

Lane v-e2e owns these files at the same time, so do not touch them: `apps/web/src/ui/ahead/*`, the Abonnements screen and its title, the setup line-editor dialog, the root layout and the `/confidentialite` first load.

## w-web-system (apps/web)

1. **WS-18.** Use named layers instead of numeric z on pinned elements:
   - `ui/bars/month-header.tsx:33` `z-30` → `z-(--z-sticky)`. It sits with TopAppBar's sticky bar.
   - `ui/bars/back-to-now.tsx:37` and `ui/bars/dock.tsx:141` → `z-(--z-dock)`.
   - The dock fade at `dock.tsx:137` → the dock layer or the sticky layer.
   - `sheet-keypad.tsx:71` keeps its local `z-1`, with an exemption.
   - Empty the allow-list in `tokens-usage.test.ts`. Check that the month header still passes under sheets and the dock.
2. **WS-07a.** Replace viewport literals with named breakpoints, after a 320/360/390 check:
   - `activity/transaction-row.tsx:187,197` `max-[21rem]`
   - `activity/editor.tsx:95` and `activity-pocket.tsx:398` `min-[22rem]`
   - `system/menu.tsx:428` `max-[22rem]`

   Map each to `slim` (350) or `compact-small`. Name the container step `@max-[17.5rem]` used in `home/cover-sheet.tsx:65` and `pocket/home-line-row.tsx` (8 uses). Empty the allow-list.
3. **WS-07b.** Give the near-equal container thresholds in the object folders named container sizes:
   - 14.5, 15 and 15.5rem → one step
   - 17 and 17.5rem → one step
   - dock 12 and 16rem

   Check each surface at 320/360/390 before and after. Shrink the allow-list as far as the checks allow, and give a reason for any entry that stays.
4. **WS-04b.**
   - Add the two amount roles that `tokens-usage.test.ts` waits for: the editor's 46px amount (`editor.module.css:219` `2.875rem`) and the 20/24 step (`:163` `1.25rem`), plus whatever `comptes-detail.module.css` needs.
   - Add them in `docs/design/tokens.json`, then run `pnpm tokens` (this lane may edit tokens.json and the generated `packages/tokens` output for these roles only).
   - Switch the CSS modules to the new roles and empty that allow-list.
   - Extend the scan to literals inside `clamp()` and `min()`. Replace each one there, or list it with a reason: `editor.module.css:102,106`, `comptes-detail.module.css:140`, `account-sheet.module.css:87`.
5. **`ui/objects/pace-row.tsx:26`.** The pace amounts carry `block wrap-anywhere whitespace-normal` at every width, so a number can break mid-figure (RC24). Make it wrap only under 200 % zoom, in the RC24 pattern. Remove the file's allow-list entry.
6. **`ui/subscriptions/subscriptions-skeleton.tsx`.** It still uses the old `pageWidth` column and plain blocks. Use MONTH_COLUMN/LIST_DETAIL and PocketSkeleton, the same way the screen does, with the back arrow ForecastHeader shows. (The skeleton file only; the screen is v-e2e's.)
7. **`ui/objects/total-figure.tsx:66-67`.** Fix the stale comment. Keep `plan-figure` only as the E2E hook and say so, or move `activity.spec.ts:83,90` to a `data-testid`, then drop the class.
8. **`ui/home/home-screen.tsx:83`.** The section heading borrows `--text-amount-body--font-variation-settings`. Use the `object.sectionTitle` role's own variation (ROND 60, as the lock's `.sec h4`). If the role lacks it, add it to tokens.json.
9. **`ui/activity/days.ts:58` and `server/services/close.ts:122`.** Replace the hand-written `day === 1 ? "1er" : day` with `dayOrdinal()`. Extend `words-guard` (or a web twin) to `apps/web/src` so it can't come back.

## w-android-copy (apps/mobile)

10. **D9 spoken amounts.** Build these from cents with `spokenMoney`:
    - `ui/ahead/AheadScreen.tsx:365` EndOfMonth's label (`endOfMonthText`)
    - `ui/plan/PlanBoard.tsx:487-494` the change rows' `amountLabel`. Build the spoken part from the cents with its sign, and keep the shown text.
    - **AS-05:** the band header label `${title}, ${spokenMoney(total)}`, the reader note, the Ce qui change rows and _il reste_
11. **0 is singular.**
    - `ui/close/close-model.ts:514` → `plural()` (_0 dépense_)
    - `ui/activity/copy.ts:171` operationsCount → `plural()`
12. **AS-12a.** Move _Cette semaine_ into `activity/copy.ts` and extend `copy-only.test.ts` to the folder's `.ts` files. Move `Nom` into `plan/copy.ts`.
13. **RA-06.** In `ui/activity/detail.ts`, use `addedText(tx)` from `@pocket/shared` for `footer`, and delete `loggedItself`/`addedOn` from `activity/copy.ts`.
14. **RA-03.** Replace the raw font families and sizes in `src/sync-mode`, `src/safety`, `src/keys` and `src/notifications` with `textStyle`/`amountTextStyle`. Extend the FAMILY scan and the `kit-literals`/`money-in-jsx` scans to all of `src` outside `fonts.ts`. Fix what the wider scan finds, for example `ElsewhereScreen.tsx:444` and `line-header-model.ts:86`.
15. **The pot's _Viser 3 000 €_ button** (`packages/shared/src/ui/comptes/pot.ts:90` builds it). Widen its separator where Android draws it (`widenSeparators`), the same way as the amounts beside it.
16. **`filterChange`** closes the line's page on every clear. It should close only when the filter that opened the page is cleared.
17. **ComptesList's expanded state** is also true when the menu was opened from the empty state. Fix it, with a test.
18. **EntryAmountField's size step** counts the NBSP. Count digits only, with a test.
19. **PlanSplit's fallback legend** (`PlanSplit.tsx:224-228`). Apply `splitCaptions`' `amount > 0` filter.
20. **À venir, Ligne par ligne.** Each row's leading icon touches its label (about 1 dp). Use the lock's gap.

## w-android-layout (apps/mobile)

21. **AS-10b.** Replace the raw literals in `ui/objects/` and `ui/bars/` with tokens (`space[n]`, objectType roles, named sizes). Lower the PENDING caps in `kit-literals.test.ts` as you go, and remove an entry when its folder is clean. If one session can't finish this, leave the caps at the honest count and report what's left.
22. **AP-08.** Give the account form's Switch the flush/inline field treatment, so its label lines up with the form's other labels.
23. **RA-05.** Center the action of the lock EmptyState (`alignSelf: 'center'`). This covers Abonnements' none-yet state too.
24. **ConfirmDialog** (`ui/system/ConfirmDialog.tsx:72-74`). Give the title the M3 dialog headline (`textStyle('headlineSmall')`) instead of body size.
25. **The loan menu** (`ui/accounts/ComptesDebts.tsx:127-136`). _Supprimer_ gets the danger colour and divider, as other destructive menu items do.
26. **LineFields' inline SelectField rows.** Stack label over value from 130 % font, as FieldRow does.
27. **MonthNote** (`ui/bars/MonthNote.tsx:26`). Align the note with the title's 16 dp inset.
28. **Home's expanded envelope.** When it sits near the bottom, its _Ajouter_/_Opérations_ buttons fall under the dock. Scroll the row into view on expand, or give the list bottom inset for the dock.
29. **Text buttons** (`update/VersionRow.tsx:84`, `ui/accounts/ComptesList.tsx:229`). Align their label with the text column (flush text button), as web does.
30. **ComptesSavings.** Its raw `width < 350` → `breakpoint.slim`.
31. **The `entry-amount` step-0 line height** is 58; the lock says 60. Fix it.

## Deferred, not in this wave

- **WP-19** (split `plan-screen.tsx`): a code-only refactor with no user-visible defect. It would conflict with every Plan fix of this round. Deferred to a cleanup lane after the merge (D11).
- **AS-18** (Expo UI's measurement warning): log noise from the library. Deferred and reported upstream (D11).
- **WT6b, AM13/RA-07, WX18–WX20:** owner decisions (D2, D3), unchanged.
