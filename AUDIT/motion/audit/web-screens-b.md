# Motion audit: web screens B

Scope: `ui/{ahead,reports,close,checkin,subscriptions,settings,emoji}`, `keys`, `sync-mode`, `local`, `pages`, `app/{setup,connexion,appareil,unlock,compte,confidentialite,kit,error,not-found}` and `(app)/{ahead,reports,close,check-in,subscriptions,settings,phrase}`.
Read from the code only: nothing was run in a browser. Paths are under `apps/web/src/` unless they start with `mobile` (`apps/mobile/src/`). "Android: not checked" means the counterpart was not read for that point.

Five shared pieces would close most of this list:

- **S1. One "sheet that keeps what it shows until it has left"**: `useSheet()` exists in `ui/home/home-sheets.tsx:33`. Move it to `ui/system` or `ui/objects` (WB2, WB3).
- **S2. One reveal for a block that appears in the flow**: `.obj-panel` + `data-open` (`ui/objects/objects.css:326` and `:753`), generic enough for errors, notes and extra fields (WB7, WB12, WB15, WB17, WB18, WB24).
- **S3. One "bar holds its place" hook**: extract `hold`/`data-still` from `ui/objects/spending-bar.tsx:290-331` (WB6).
- **S4. `.pocket-step` with `data-dir`** (`app/globals.css:926`) for every step or panel swap (WB4, WB13, WB14).
- **S5. One list-row pattern**: Activité's grid row (`(app)/activity/activity-screen.tsx:526`) for a row that leaves, the same opening for a row that arrives (WB10, WB16, WB20).

## P1

### WB1 · P1 · Clôture and Point, from `expanded` · misuse

- `ui/close/slip-pocket.tsx:158-171`, `ui/close/close-parts.tsx:41-45`
- Trigger: answering a slip on a window with two columns.
- Now: the pocket's own offset is applied to everything that follows it: `for (const el of [pocket, ...document.querySelectorAll("[data-follows-pocket]")]) el.animate([{ translate: "0 ${was - now}px" }, { translate: "0 0" }], move)`. The follower is the detail column, always marked `data-follows-pocket=""`, but from `expanded` the page is `expanded:grid … expanded:items-start`: that column did not move. It jumps down by the slip's height, then glides back.
- Should: measure each element's own top before and after, and animate only the ones that moved. Same tokens (`spatial-default` 325 ms, `standard-spatial-slow` curve).
- Catalogue: `close.step.continue-or-return-through-the-review`. Android: one column, not concerned.

### WB2 · P1 · Sheets of À venir, Rapports, Abonnements and sync off · misuse (entrance with no exit)

- `ui/ahead/ahead-content.tsx:106` (`{sheet && (<Project …`), `ui/reports/reports-unplanned.tsx:119` (`{sheet ? (<Suspense …<Prevoir`), `ui/subscriptions/subscriptions-screen.tsx:399` (`{sheet ? (<Suspense …<SubscriptionForm`), `sync-mode/turn-off.tsx:77` (`{open ? <TurnOffDialog …`)
- Trigger: closing the sheet by ×, Escape, the scrim, _Plus tard_, or a save.
- Now: the sheet is mounted with `open` hard-coded and removed from the page as soon as the state goes back to null. The 150 ms fade of the sheet and its scrim never plays: it vanishes.
- Should: keep it mounted and drive `open`; S1. The lazy loading (`Suspense`) can stay: mount on first opening, keep after.
- Catalogue: `ahead.project.open`, `ahead.subscription.form`, `sync.step.begin-switching-synchronization-off`. Android mounts `FormSheet` conditionally too (`mobile/ui/ahead/AheadScreen.tsx:132`, `mobile/ui/subscriptions/SubscriptionsScreen.tsx:377`, `mobile/ui/reports/ReportsScreen.tsx:206`); whether `FormSheet` still plays its exit was not checked.

### WB3 · P1 · Dialogs that lose their title and content while they fade out · misuse (stale exit frame)

- `ui/close/bills-slip.tsx:198-207`, `ui/checkin/checkin-screen.tsx:486-487`, `keys/devices-section.tsx:320`, `app/setup/steps/accounts-step.tsx:192-215`, `app/setup/steps/pots-step.tsx:109-123`, `app/setup/steps/lines-step.tsx:271-282`, `app/setup/steps/groups-step.tsx:98-107`, `app/setup/steps/begin-step.tsx:462-466`
- Trigger: closing or saving any of these dialogs.
- Now: one state is both "open" and "what is shown", so both go at once: `title={target ? C.paidTitle(target.name) : ""}` with `{target ? <PaidForm …/> : null}`; `{open ? <FixForm …/> : null}`; `title={line ? C.amountTitle(line.name) : ""}`. During the 150 ms exit the dialog collapses to an empty box. Two change their words instead: `title={sheet?.pot ? "Modifier la poche" : "Créer une poche"}` turns _Modifier_ into _Créer_, and the group editor's `initial` falls back to an empty _cottage_ group.
- Should: S1, the last content stays until the exit ends.
- Catalogue: `setup.sheet.edit-an-existing-setup-row`, `devices.dialog.remove-a-device-or-mark-it-lost`, `close.paymentflow.review-an-unconfirmed-bill`, `check-in.amount.corriger-the-bank-balance`. Android: not checked.

### WB4 · P1 · Premiers pas, step to step · snap

- `app/setup/setup-step.tsx:66` and `:82-101`, `app/setup/layout.tsx:49-55`, `ui/plan/setup-progress.tsx:38`, `app/setup/steps/step-frame.tsx:71`
- Trigger: Continuer, Passer, Retour.
- Now: `router.push("/setup/${next}")` swaps the title, help and form with nothing between; the layout has no `ScreenArrival` (only `app/(app)/layout.tsx:45` has it) and no `.pocket-step`. The progress is drawn inside each page, so each step mounts a new one and its `transition-colors` has no earlier colour to start from. The documented motion ("the highlighter moves to the next step", principles § Data changes) is not built.
- Should: S4 around the title and form, `data-dir="back"` on Retour; move `SetupProgress` into the persistent layout with a single highlighter that moves (`spatial-default`); reduced: the fade only. Pages may be kept mounted (`cacheComponents`), so set the direction at each show, not once.
- Catalogue: `setup.step.continue-to-the-next-setup-step`, `setup.step.skip-an-optional-step`, `setup.step.return-to-a-previous-step` (web `partial`). Android: routes replaced under a plain `animation: "fade"` (`mobile/app/_layout.tsx:71`), so the two differ.

### WB5 · P1 · Clôture, Clôturer · snap

- `ui/close/close-screen.tsx:810-849` (`CloseRoute`), `:531` (`ClosedSummary`)
- Trigger: Clôturer.
- Now: the slip falls in `CloseScreen`; then `closeHold` lets go and `ClosedSummary` replaces the whole screen with its own `useSlipDrop()`, whose `moved` is null, so `SlipPocket`'s effect returns at once. The pocket jumps up by the slip's height just before its stroke is drawn. In Point, where the same component stays, the pocket glides up.
- Should: carry the pocket's painted top across the swap (one `SlipPocket`/control owned by `CloseRoute`), so the same 325 ms move plays.
- Catalogue: `close.close.cloturer-the-budget-month`. Android: `mobile/ui/close/PocketSlips.tsx` has the lift (`LIFT_MS`); whether it survives the closing swap was not checked.

### WB6 · P1 · À venir, Abonnements, Rapports, Point: opening a bar under an open one · inconsistent

- `ui/ahead/ahead-content.tsx:265`, `ui/subscriptions/subscriptions-screen.tsx:171`, `ui/reports/reports-content.tsx:111` and `:118-119`, `ui/checkin/checkin-screen.tsx:759-766`
- Trigger: pressing a bar while one above it is open.
- Now: plain toggles (`setOpen(active ? null : m.month)`). The panel above closes over 193 ms and the pressed bar slides up from under the pointer. Home's `SpendingBars` (its only user, `ui/home/home-screen.tsx:417`) measures the bar, closes the one above at once (`data-still`) and scrolls by the difference.
- Should: S3.
- Catalogue: `ahead.detail.open-a-coming-month` and `ahead.detail.open-a-subscription` ("Keep the bar still and focus on it. Close any other row."), `reports.detail.choose-a-group-bar-or-hors-plan`. Android: not checked.

## P2

### WB7 · P2 · Clôture, _Novembre en détail_ · snap

- `ui/close/close-parts.tsx:264-299`, `ui/close/lock.css:169-198` and `:318-321`
- Trigger: opening a row of the sum.
- Now: a bare `<details>`: the lines appear and the page jumps. Only the chevron turns, and on the wrong token: `transition: rotate var(--duration-effects-default)` (a movement on an opacity token).
- Should: `.obj-panel` (or `::details-content` with the same tokens: 193 ms, `standard-spatial-default`); chevron on `spatial-fast` like `ui/home/bill-sheet.tsx:135`.
- Catalogue: `close.expand.afficher-toutes-les-lignes`. Android: also snaps, and swaps two icons (`mobile/ui/close/CloseParts.tsx:594`).

### WB8 · P2 · À venir, line-by-line list, open a section · snap

- `ui/ahead/ahead-content.tsx:362-364` and `:396`
- Now: `rows = t.rows.flatMap((r) => expanded.includes(r.id) ? [r, ...(r.children ?? [])] : [r])`: the rows are inserted at once; the icon is swapped (`expand_less` / `expand_more`).
- Should: height opens over `standard-spatial-default` and rows fade in; one `expand_more` that turns 180° as in `ui/plan/plan-bars.tsx:64-68` (principles § Data changes, group expand). The rows share one grid, so each needs its own 0fr → 1fr wrapper, or a subgrid panel.
- Catalogue: `ahead.lines.expand`. Android: the same snap and icon swap (`mobile/ui/ahead/AheadScreen.tsx:543`).

### WB9 · P2 · À venir, ticket or _Voir_ · inconsistent

- `ui/ahead/ahead-content.tsx:127-132` (and `:143-144` for `#lines`)
- Now: `row?.scrollIntoView({ block: "center" })`, no `behavior`: the page jumps, measured before the panel opens.
- Should: smooth unless reduced, as `ui/plan/plan-pocket.tsx:34-40`; bring the open panel into view after it settles, as Home's `reveal` does. Keep the arrival from `?month=` instant.
- Catalogue: `ahead.ticket.open`. Android scrolls smoothly (`animated: !reduced`, `mobile/ui/ahead/AheadScreen.tsx:170-173`).

### WB10 · P2 · Abonnements, rows added, stopped or moved · snap

- `ui/subscriptions/subscriptions-screen.tsx:302-325` and `:395-396`
- Trigger: adding, stopping or resuming a subscription, or a date passing.
- Now: the lists _soon_, _later_ and _stopped_ are re-rendered: a stopped row vanishes from one and appears in another at once. `RowFades` (Home, Plan, Activité) is not used.
- Should: S5 for the person's own change; `RowFades` for changes from elsewhere.
- Catalogue: `ahead.subscription.save`, `sync.quiet.receive-an-automatic-date-or-list-change`. Android: not checked.

### WB11 · P2 · Abonnements, _Tester sans_ · snap

- `ui/subscriptions/subscriptions-screen.tsx:166-178` and `:189`
- Now: `{!testing ? <span className="obj-level opacity-80" …/> : null}`: the bar's level is removed at once, the outline and the strike-through too, while the pocket's figure counts over 450 ms.
- Should: keep the level mounted and give it a length of 0: `.obj-level` already eases `inline-size` (`objects.css:779`). Outline and pencil on `effects-default`.
- Catalogue: `ahead.subscription.trial` (`trialCost`). Android: not checked.

### WB12 · P2 · Abonnements, the stop tray · snap

- `ui/subscriptions/subscriptions-screen.tsx:89-139`
- Now: `const tray = first ? (… <Tray …) : null`: the tray appears and leaves at once; the dock goes with it (`data-full-screen-form`). `ui/objects/tray.tsx` has no motion of its own.
- Should: on a phone, rise from the bottom (`standard-spatial-default`) with a fade, leave on `exit`; from `large`, where it sits in the flow, S2. Put it in `Tray` so that Plan's trays follow. The first opening waits for the lazy chunk: animate from mount, not from the press.
- Catalogue: `ahead.subscription.trial` ("Reveal the stop tray"). Android: `BottomBar tray` (`mobile/ui/subscriptions/SubscriptionsScreen.tsx:328`), motion not checked.

### WB13 · P2 · Turning sync off, steps 1 → 2 → 3 · snap

- `sync-mode/turn-off.tsx:215`, `:226-275`, `:276-340`
- Now: title, body and buttons are swapped by `step === 1 ? … : step === 2 ? …`; the dialog changes height in one frame. The phone list arrives later with nothing in its place (`{phones ? (<RadioGroup … ) : null}`, `:282`), and pushes the buttons down. The backup line and the notes swap at once (`:314`, `:325`, `:334`). `SetupProgress` stays mounted here, so its colour does play.
- Should: S4 on the body (`data-dir="back"` on the way back); a still placeholder of the list's height; S2 for the notes.
- Catalogue: `sync.step.begin-switching-synchronization-off`. Android: separate routes (`mobile/sync-mode/TurnOffScreen.tsx:54`), so a fade.

### WB14 · P2 · Unlock page: panels and pairing code · snap

- `keys/unlock.tsx:87-107`, `:283-287`, `:310-345`
- Now: _locked_, _code_ and _words_ are swapped by a ternary with no motion. The code square goes skeleton → QR → _expired_ → skeleton → QR at once, and the caption under it moves the layout. _pairingFailed_ pushes the buttons down when it appears.
- Should: S4 between the panels; `.m-crossfade` in the code's square on a fixed box (skeleton itself still); S2 for the failed line.
- Catalogue: `recovery.field.choose-jai-mes-12-mots-and-enter-words`, `devices.code.renew-an-expired-pairing-code`. Android: n/a for the code; words screen not checked.

### WB15 · P2 · _Un autre jour_ (setup and Réglages) · snap

- `app/setup/steps/start-day-step.tsx:58`, `ui/settings/start-day-dialog.tsx:105`; previews at `:68` and `:117`
- Now: `{choice === "other" ? <Select …/> : null}`: the select pops in, the dialog grows and re-centres. The preview sentence changes with no fade, while `ResultStrip` fades the same kind of sentence (`useValueFade`, `ui/pocket/result-strip.tsx:118`).
- Should: S2 for the select, `useValueFade` for the sentence.
- Catalogue: `setup.radio.pick-a-start-day-or-un-autre-jour`, `settings.select.choose-a-new-budget-start-day`. Android: the same snap (`mobile/ui/settings/StartDaySheet.tsx:51`).

### WB16 · P2 · Setup, an item joins or leaves a list · snap

- `app/setup/steps/accounts-step.tsx:113-123`, `app/setup/steps/pots-step.tsx:68-93`, `app/setup/steps/groups-step.tsx:45` and `:111-123`, `app/setup/steps/lines-step.tsx:238-252`
- Now: plain `.map` lists: the new account, pot, group or line appears at once behind the closing dialog. The first line also shifts its button (`rows.length > 0 ? "ms-12" : "ms-9"`, `:260`); the first loan brings its whole section.
- Should: principles § List insert: height opens, then the content fades in (S5).
- Catalogue: `setup.insert.add-an-account-card-cash-balance-or-loan`, `setup.insert.create-a-savings-pocket`, `setup.insert.create-a-custom-group`, `setup.insert.add-a-planned-line-or-save-and-add-another`. Android: not checked.

### WB17 · P2 · Error boxes in forms and sheets · snap

- `ui/system/form-feedback.tsx:19-31` (setup's `errorBox`), `ui/objects/sheet-error.tsx:20`, used at `ui/ahead/ahead-content.tsx:720`, `ui/ahead/forecast.tsx:69`, `ui/reports/prevoir.tsx:156`, `ui/subscriptions/subscriptions-screen.tsx:136` and `:334`; `ui/close/leftover-choice.tsx:201-208`; `keys/unlock.tsx:434-443`
- Now: `if (!message) return null;` then a full-height box: everything under it jumps, twice (shown, then cleared on retry).
- Should: S2 inside `FormError` and `SheetError`, so every form gains it: height opens with a fade, no shake, no colour pulse. Keep the last message while it closes. Note that there are two components called `FormError` (`ui/system/form-error.tsx:12` and `form-feedback.tsx:12`): fix both or merge them.
- Catalogue: missing. Android: not checked.

### WB18 · P2 · Clôture, where the leftover goes · snap

- `ui/close/leftover-choice.tsx:174-199`, `ui/close/lock.css:208-226`
- Now: choosing a pot inserts the −/+ row at once (`{view.step && chosenPot ? (…`) and pushes _Clôturer_ and the pocket down. The selection ring (`.cl-choice:has(:checked)`, `.cl-pot:has(:checked) .obj-pot`) has no transition; the pot's level beside it moves over 450 ms.
- Should: S2 for the row, `effects-fast` for the ring (as the kit's radio and segments).
- Catalogue: `close.radio.choose-what-happens-to-the-leftover`. Android: also a conditional row (`mobile/ui/close/CloseParts.tsx`, `close-step`).

### WB19 · P2 · Clôture, the chosen pot's balance and share · snap

- `ui/close/leftover-choice.tsx:136` (`{tile.amount}`), `:190` (`{formatMoney(view.step.put)}`), `:160-170`
- Now: the amounts are replaced at once while the level climbs. The approved entry says the balance moves with the level.
- Should: `useCountTo` (`ui/close/slip-pocket.tsx:223`) on the pot's balance; the −/+ figure can stay immediate (it follows the finger), the _En décembre_ line on `useValueFade`.
- Catalogue: `close.radio.choose-what-happens-to-the-leftover` (Android `missing`: `{p.amount}` is plain there too).

### WB20 · P2 · Appareils: rotation, removal, loading · snap

- `keys/devices-section.tsx:138-158`, `:159-169`
- Now: `{rotating !== null ? (<div …progress) : null}` appears above the list and pushes it, then leaves at once. A removed device's row disappears in one frame. Skeleton → list has no fade: it is inside the settings page, so `ScreenArrival` does not cover it.
- Should: S2 for the progress block, S5 for the row, `.m-crossfade` for the list's first show (skeleton still).
- Catalogue: `devices.progress.rotate-keys-after-removal` (`partial`), `devices.dialog.remove-a-device-or-mark-it-lost`. Android: not checked.

### WB21 · P2 · Point, the day columns when a purchase is filed · snap

- `ui/checkin/checkin-screen.tsx:591-612`, `ui/close/lock.css:267-270`
- Now: the yellow part is removed and the white one takes a new `blockSize` at once: only `opacity` has a transition. _Reste à dépenser_ beside it counts over 450 ms, and the same columns in Rapports and À venir ease.
- Should: keep both parts mounted and transition `block-size` on `--budget-plan` with `standard-spatial-default` (Rapports' `GROW`, `ui/reports/reports-pocket.tsx:20`).
- Catalogue: `check-in.chip.assign-a-line-to-an-unplanned-transaction`. Android: static heights too (`mobile/ui/checkin/CheckInParts.tsx:221` and `:231`).

### WB22 · P2 · Abonnements and À venir, the slip in the pocket · inconsistent

- `ui/subscriptions/subscriptions-screen.tsx:346-372`, `ui/ahead/ahead-content.tsx:163-187`
- Now: `slips={changed?.corrected ? <div className="obj-slip …"> : null}`: once the price is corrected or the short month covered, the slip vanishes and the pocket jumps up. On Home the same object drops into the pocket and the pocket follows (`ui/objects/slip-stack.tsx`), in Clôture and Point too.
- Should: drop it with the same helper (`useSlipDrop` or `SlipStack`), then lift.
- Catalogue: `ahead.subscription.slip`. Android: not checked.

### WB23 · P2 · Réglages, the export rows · snap

- `ui/settings/list-row.tsx:51-52`, `ui/settings/export-section.tsx:63-103`
- Now: `loading` only sets `aria-busy` and `disabled`, so the pressed row and the other look the same (both dimmed) and nothing says which one works. Every `Button` shows `ButtonProgress` after 300 ms. _Préparation…_ pops in under the card.
- Should: `ButtonProgress` in the row's icon slot with the same 300 ms budget (hidden or reduced: as in `Button`); S2 for the line.
- Catalogue: `settings.download.export-csv-or-json` ("Progress changes to a ready or failed state"). Android shows only the line (`mobile/ui/settings/SettingsScreen.tsx:154`).

### WB24 · P2 · Connexion, the note · snap

- `app/connexion/sign-in-form.tsx:67-69`
- Now: `{note ? <SignInNote …/> : null}` in a slot that is `empty:mt-0`, inside a vertically centred card: a cancelled or failed sign-in makes the card grow and shift both ways, moving Google's button from under the pointer.
- Should: S2 on the slot (keep the live region mounted).
- Catalogue: `sign-in.retry.retry-a-cancelled-or-unavailable-sign-in`. Android: not checked.

### WB25 · P2 · Setup step 6, a balance opened in place · snap

- `app/setup/steps/begin-step.tsx:328-349`, total at `:303`
- Now: `{editing ? (<div className="pb-2"><MoneyField …) : null}` inserts the field at once, focuses it, and pushes the list. The total above changes at once while the pinned figure fades (`ResultStrip`).
- Should: S2 for the field (focus still at once); `useValueFade` on the total.
- Catalogue: `setup.amount.correct-an-opening-balance-or-a-one-month-amount`. Android opens a sheet (`mobile/ui/setup/steps/BeginStep.tsx:278`), not concerned.

### WB26 · P2 · Columns dimmed while a month is read · reduced

- `ui/ahead/forecast.tsx:182`, `ui/reports/reports-pocket.tsx:107`, `ui/reports/reports-bars.tsx:185`
- Now: `motion-safe:transition-opacity` (and `motion-safe:transition-[height,opacity]`): with reduced motion the fade goes too and the columns blink at every month. Point keeps its fade in both modes (`ui/close/lock.css:269`).
- Should: `transition-opacity` always, only `height` under `motion-safe`.
- Catalogue: `ahead.pocket.read`, `reports.chart.select-a-month`. Android: opacity is an animated value in both (`mobile/ui/ahead/Forecast.tsx:251`, `mobile/ui/reports/ReportsPocket.tsx:205`); its reduced form was not checked.

### WB27 · P2 · The lock's layers (unlock, first sync, data home) · snap

- `keys/gate.tsx:422-433`, `keys/unlock.tsx:72` and `:459`, `sync-mode/data-home.tsx:102`
- Now: `fixed inset-0` layers mounted and unmounted at once: unlocking cuts from the page to the first sync, then to the app.
- Should: fade the layer out on `exit` over the app once it is ready, and cross-fade between two layers (`effects-default`). Never fade the lock _in_ over a budget: covering must stay immediate. The incoming app must not play a second arrival under it.
- Catalogue: `devices.progress.wait-for-initial-synchronization` (`partial`), `devices.next.ouvrir-mon-budget`. Android: not checked.

## P3

### WB28 · P3 · À venir's bars · dead

- `ui/ahead/forecast.tsx:124`: `motion-safe:ease-out`. The theme resets `--ease-*` (`packages/tokens/css/tokens.css:22`), so the class produces nothing and the 450 ms height uses the default effects curve. Rapports uses `ease-(--easing-standard-spatial-default)`. Should: reuse `GROW`. The same dead class is in `ui/activity/activity-pocket.tsx:230` (outside this part). Catalogue: `ahead.amount.change-a-subscription`. Android: its own timing (`mobile/ui/ahead/Forecast.tsx:222`).

### WB29 · P3 · À venir, the month marker · misuse

- `ui/ahead/ahead-content.tsx:487` and `:531`: `transition-[left]` with `standard-spatial-default` duration and no easing class, so an opacity curve drives a movement. Should: add `motion-safe:ease-standard-spatial-default`, as `ui/pocket/line-bar.tsx:16`. Catalogue: `ahead.lines.read`. Android: animated marker (`mobile/ui/ahead/AheadScreen.tsx:413`).

### WB30 · P3 · Reading a column, three recipes · inconsistent

- À venir `opacity-40` on `effects-fast` (`ui/ahead/forecast.tsx:182-183`), Rapports `opacity-50` on `effects-fast` (`ui/reports/reports-pocket.tsx:107-108`), Point `0.45` on `effects-default` (`ui/close/lock.css:269`, `:293`). Point also clears with a plain `IconButton` (`ui/checkin/checkin-screen.tsx:568`) where the others use `PocketClose`. Should: one duration (`effects-fast`: it follows the finger); the resting opacities are locked, ask before changing them. Catalogue: `ahead.pocket.read`, `reports.chart.select-a-month`; Point's day reader is missing.

### WB31 · P3 · À venir and Abonnements, the opened bar's card · snap

- `ui/ahead/ahead-content.tsx:259` and `:271`, `ui/subscriptions/subscriptions-screen.tsx:160`: `active && "bg-slip"` and the outline change at once under a panel that takes 193 ms. `SpendingBar` and `ReportBar` have `transition-colors` on `effects-default`. Should: the same classes. Catalogue: `ahead.detail.open-a-coming-month`. Android: not checked.

### WB32 · P3 · Compte supprimé → supprimer aussi les données · snap

- `ui/settings/account-section.tsx:409-421`: `if (deleted) return <DeleteLocalDataDialog open …/>` replaces the open dialog: the first is cut, the scrim drops and fades in again. Should: one dialog whose content steps (S4), or close, then open. Catalogue: `settings.validate.type-the-requested-confirmation-to-delete-the-account`. Android: not checked.

### WB33 · P3 · Se déconnecter with unsent changes · snap

- `ui/settings/account-section.tsx:316-346`: the unsent line, the export button and the _SUPPRIMER_ field appear or go as the live count changes; the dialog resizes at once. Should: S2 for the block. Catalogue: `settings.download.preserve-unsent-changes-before-sign-out`. Android: not checked.

### WB34 · P3 · Abonnement form · snap

- `ui/subscriptions/subscription-form.tsx:165` (month row for _Par an_), `:141` (`match && "opacity-40"` with no transition), `:182-199` (the buttons swap). Should: S2 for the row, `transition-opacity` on `effects-default`. Catalogue: `ahead.subscription.form`. Android: not checked.

### WB35 · P3 · Project sheet, the preview · snap

- `ui/ahead/ahead-content.tsx:585-676`: the ready month, the sentence and the margins are replaced at once at each digit. The entry says `quiet`. Should: `useValueFade` on the month and the sentence, as `ui/objects/purchase-sheet.tsx:51`; not on the typed amount. Catalogue: `ahead.project.preview`. Android: not checked.

### WB36 · P3 · Point, a day read · snap

- `ui/checkin/checkin-screen.tsx:740-752`: `if (read !== null) return <Section …>`: the week's budget and tickets are replaced by the day's purchases, and the page's height changes under the finger. Should: a quiet cross-fade at most when entering and leaving; between two days, at once. Catalogue: missing. Android: not checked.

### WB37 · P3 · Setup, small lines · snap

- `app/setup/steps/lines-step.tsx:294` (_Sans revenu prévu…_ in the pinned strip) and `app/setup/steps/begin-step.tsx:419` (the note under an unticked bill) appear at once. Should: S2. Catalogue: `setup.check.include-upcoming-bills-and-savings`. Android: not checked.

### WB38 · P3 · Setup, first show · inconsistent

- `app/setup/setup-step.tsx:66` and `:139-148`: the skeleton hands over with no fade and has no `data-skeleton`, which every other one carries; step 6 draws nothing until it has read (`begin-step.tsx:100`). Should: `data-skeleton`, and `ScreenArrival` around the setup's `<main>`, together with WB4 so one owner decides. Catalogue: missing. Android: blank until the store opens (documented).

### WB39 · P3 · Clôture, a bill unticked or repriced · snap

- `ui/close/bills-slip.tsx:145` and `:156-162`: strike-through and pencil ↔ ink change at once while the checkbox animates. Should: `transition-colors` on `effects-fast`. Catalogue: `close.paymentflow.review-an-unconfirmed-bill`. Android: not checked.

### WB40 · P3 · Connexion, signing in · snap

- `app/connexion/google-button.tsx:125`: `opacity-38` at once, and no progress while the next page loads (Google draws the button, so `ButtonProgress` cannot sit inside it). Should: `transition-opacity` on `effects-default`; a progress would be a design decision. Catalogue: `sign-in.press.continuer-avec-google`. Android: not checked.

### WB41 · P3 · Progress bars · misuse

- `keys/unlock.tsx:474`, `keys/devices-section.tsx:153`: `transition-[width]` on a determinate bar, a layout property at each percent. Should: `scale` from the start edge, same tokens. Catalogue: `devices.progress.wait-for-initial-synchronization`. Android: `ProgressFill`, not checked.

### WB42 · P3 · Slip timings against the approval · inconsistent

- `ui/close/slip-pocket.tsx:88`, `:160`: the fall lasts 296 ms (`standard-spatial-slow`) and the lift 325 ms (`spatial-default`); the approval says 260 and 350. Android's lift is 350 (`mobile/ui/close/PocketSlips.tsx:44`). Should: decide once, tokens or approval, and write it down. Catalogue: `close.step.continue-or-return-through-the-review`.

## Checked and right

- Pending buttons: progress after 300 ms with a still label, on every `Button` in these screens.
- Clôture and Point: the slip's fall and the next one's rise, the slip restored when a save fails, a second tap ignored while one falls, final state at once under reduced motion.
- The closing stroke plays only right after closing, never on a return.
- Point's _Reste à dépenser_ and per-day figures: `useCountTo` starts again from what is painted.
- Pot levels in Clôture: 450 ms, reduced at once.
- The month-close loader stops when hidden or reduced.
- Rapports: at rest on arrival; bars and columns move on from their painted length; figure and sentence change at once (approved).
- À venir, Abonnements, Rapports and Point panels use the same `.obj-panel` or the same motion as Home; reduced: at once (approved).
- `ScreenArrival` covers À venir, Rapports, Clôture, Point, Abonnements, Réglages and Tes 12 mots, with no replay on Back.
- Tes 12 mots: its two actions stay readable during the arrival (`data-recovery-actions`).
- Skeletons, empty states, native selects and date fields are still, as the rules ask.
- Radio, checkbox, switch and segments in these screens come from the kit, on `effects-fast`.
- `ui/emoji`, `pages/500`, `error`, `not-found`, `compte/supprimer`, `confidentialite`, the print kit: static pages, stillness is right.
- `/appareil`: the link or its message arrives in a reserved 48 px slot, nothing moves.
- Reminders: the web has only a sentence (`C.remindersWeb`), no switch or time row to animate.

## Not checked

- Nothing was watched in a browser or on a device; no `motion:check`, `motion:test` or E2E was run. WB1, WB5 and WB2 deserve a recording first.
- Android counterparts, except where a file and line are given.
- The end of setup (_Commencer_ → Home, `setup.finish.commencer`) and _Repartir d'aujourd'hui_ → Home.
- `sync-mode/data-home.tsx` beyond its layer and its first dialogs; the migration screens.
- The field error line under inputs, the snackbar and the dialog shell: system components, another auditor's part.
- `app/kit`: development gallery, skimmed only.
