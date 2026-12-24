# Actions round

Named round `actions`: integration branch `actions-round`, cut from `main` at `d81cee0d`; lanes `actions/<lane>`. Follows [phase-sessions.md](../phase-sessions.md).

**The owner's words (23 December 2026):** "Let's go over the whole app and make sure all possible intuitive actions are implemented. Like anything the user might try and think would happen, if it's relevant, then we implement it. It's a huge process, fill in all the gaps and think of everything. Use any tool necessary."

- **Matrix:** [AUDIT/actions/matrix.md](../../../AUDIT/actions/matrix.md), one row per element and thing tried, with its verdict and lane. The evidence (file:line on both apps) is in `AUDIT/actions/raw/`.
- **Lane of each gap:** [AUDIT/actions/lanes.tsv](../../../AUDIT/actions/lanes.tsv). A lane builds every id on its row, both apps where the raw row says so.

## Decisions

1. **What is built.** Every `build` row. A gap in the raw tables is a claim read in the code: the lane confirms it on the current code before building, and reports a row that turns out to be there already.
2. **What stays out.** 03-features' _Never_ and _Later_ rows, app-wide web shortcuts, sums from a `+` key, swipes on content, and anything that changes a locked screen's resting look, the meaning of a figure, or data an older install can't read. Those with a real need are under [Questions for the owner](#questions-for-the-owner).
3. **One gesture, one wording.** Hold (Android) and right click or the context-menu key (web) open the same menu as the object's own ⋮. Every item in such a menu is also reachable without the gesture (the object's page, its ⋮, or a TalkBack custom action). The menu's items come from one list per object, shared by the hold menu and the ⋮.
4. **Rows that name a thing open it.** A purchase opens its operation, a line opens its operations or its editor as Home's bars do, a pot, account or loan opens its page. Back returns to the same place, with the same day, bar or month open.
5. **Undo.** A change that rewrites several months, or that creates or archives something, shows its snackbar with _Annuler_. Single-field edits stay silent, as patterns § Undo says. patterns.md is updated where a row changes it.
6. **Leave guard.** Every sheet with a typed value asks _Abandonner les modifications ?_ on Escape, ×, Back and an outside press, with the parts that exist (`useDialogGuard`, `DiscardDialog`).
7. **Copy.** Existing words first ([09-content](../../design/09-content.md)). New strings are the ones in [Copy](#copy) below, added to 09-content and the shared copy objects by the lane that needs them. A lane that needs another string reports it instead of inventing one.
8. **Motion.** No new interaction designs. Menus, sheets, rows and snackbars reuse their approved IDs; new applications are recorded as `reuse`, `native` or still. The motion session (`motion-round`) owns `docs/design/motion/**`, `packages/tokens`, `ui/system`, `ui/objects`, `ui/bars`, `ui/pocket` and Android's `ui/motion.ts`: a lane adds a file beside a shared component, or reports the change it needs. Receipts are re-recorded on the merged tree.
9. **Keel ships first** (owner, 23 December: "Yes, Keel first"). `keel-landing` (`905479d4`, then `4c8e2f1e`, its gate's first test fix) is merged into `actions-round`, and this round ships after it and after `motion-round`. `motion:impact` and review diffs use what is merged below this round (`keel-landing`, then `motion-round`) as the base, not `main`. Rows Keel closes were checked again on the merged code (`AUDIT/actions/keel-check.md`, which later lanes read before the raw evidence) and are not rebuilt. Fixes from Keel's gate are merged in later and listed under Outcome. Wave A was cut from `main` before the answer; its lanes touch no Keel file. Lanes are marked below: **free** touches no file Keel changes, **keel** does.
10. **`/reports` is at its 394 kB budget.** Nothing is added to a component it loads without trimming the same amount.
11. **Old installs.** A new command writes only record shapes that the shipped APK already reads (edits, archives and deletions of existing kinds). The contracts lane proves this with a test for tags, accounts, pots and lines.

## Copy

| Where                 | String                                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operation menu        | _Rembourser_, _Changer de ligne_, _Voir [ligne ou compte]_                                                                                                                          |
| Account and pot menus | _Ajouter une dépense_, _Ajouter un revenu_, _Mettre de l’argent_, _Reprendre de l’argent_, _Copier le solde_, _Ajouter la mensualité_, _Monter_, _Descendre_                        |
| Pickers               | _Nouveau groupe_, _Nouvelle ligne…_, _Créer la ligne « [nom] »_, _Nouvelle poche_, _Nouveau compte_                                                                                 |
| Plan menus            | _Voir les opérations_, _Dupliquer_, _Renommer_, _Pas ce mois-ci_, _Prendre sur une autre ligne_, _Groupes archivés_                                                                 |
| Tags                  | _Renommer l’étiquette_, _Supprimer l’étiquette_; snackbars _Étiquette renommée_, _Étiquette supprimée_; error _Donne un nom à cette étiquette_                                      |
| Snackbars             | _Compte modifié_, _Compte ajouté_, _Poche ajoutée_, _Prêt ajouté_, _Compte supprimé_, _Poche supprimée_, _Compte désarchivé_, _Ligne désarchivée_, _Groupe archivé_, _Plan modifié_ |
| Clôture, Rapports     | _Montant pour la poche_, _Voir dans les rapports_, _Voir le mois en cours_                                                                                                          |

## Lanes

Each lane owns the files its rows name in `raw/`, plus their tests, the screen docs it makes true again, and its motion receipts. Shared contracts belong to `contracts`.

| Lane           | Rows                                                              | Keel                              | Owns                                                                                                                                                           |
| -------------- | ----------------------------------------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keys`         | the 12 words, unlock, pairing, devices, restore                   | free                              | web `src/keys/{unlock,devices*}`, Android `src/keys/screens`, `src/safety` screens Keel leaves alone, `packages/shared/src/keys/words.ts`                      |
| `setup`        | setup steps, Réglages parity                                      | free                              | web `src/app/setup`, `ui/settings` (not `account-section.tsx`), Android `ui/setup`, `ui/settings`                                                              |
| `plan-web`     | Plan, groups, archived lines on both apps, where the file is free | free                              | web `ui/plan` (not `instalment-dialog`, `overrides-section`), `app/(app)/plan`; Android `ArchivedLinesScreen`, `GroupActions`, `LineFields`, `plan-actions.ts` |
| `contracts`    | new commands and helpers                                          | keel (3 registry files, additive) | new files in `packages/shared/src/commands`, `views`, `format`                                                                                                 |
| `comptes`      | accounts, pots, loans                                             | free but `account-sheet.tsx`      | `ui/accounts` on both apps, `packages/shared/src/ui/comptes`                                                                                                   |
| `point`        | Point de la semaine                                               | web keel, Android free            | `ui/checkin` on both apps                                                                                                                                      |
| `home`         | Home's sheets, _Hors plan_                                        | keel                              | `ui/home` on both apps                                                                                                                                         |
| `shell`        | sync status, navigation, manifest, sharing                        | keel                              | web navigation, `sync-section`; Android `sync-mode`, `deep-link`, config plugins                                                                               |
| `fields`       | amount and text fields                                            | keel                              | needs the motion session for `ui/system`                                                                                                                       |
| `ledger-rows`  | rows, search, tags                                                | keel                              | `ui/activity` on both apps                                                                                                                                     |
| `ledger-add`   | Add and the editor's choices                                      | keel                              | `ui/add` on both apps, the operation editor                                                                                                                    |
| `plan-android` | the Android editor and Plan screen, undo after a save             | keel                              | Android `ui/plan`                                                                                                                                              |
| `horizon`      | À venir, Abonnements                                              | keel                              | `ui/ahead`, `ui/subscriptions` on both apps                                                                                                                    |
| `lookback`     | Rapports, Clôture                                                 | keel                              | `ui/reports`, `ui/close` on both apps                                                                                                                          |
| `gaps`         | What the hands-on passes added, after the lanes it follows        | keel                              | web Plan's editor and group panel, focus after an answer; the Android pass adds to it                                                                          |

### `contracts`: the shared pieces, test first

- `tag.rename`, `tag.delete`, and their undo. A name that exists merges into it. Deleting takes the tag off every operation.
- `account.delete` (no operation, no line, no pot, not the default) and `pot.delete` (balance zero, nothing _à reprendre_), with undo; refusals use the words in 09-content.
- `group.unarchive` that can restore one line without the lines archived with it (plan B2).
- `plan.restore`: takes the previous records a line save returned and puts them back, refused when one has changed since.
- `transferPlaces`: a savings account is always offered as _Vers_ (accounts bug 1), and a start "towards" a place.
- `closeShareSet` beside `closeShareStep`; a set beside `prevoirStep`.
- `sumAmounts(text)`: `12+3,50` → 1550 cents, each term read by the French parser, no other operator.
- `pasteWords(text, from)` and a blank word reported as such (system B3).

## Bugs taken with the lanes

Each starts with a failing test that reproduces it; one that doesn't reproduce is dropped with a note.

| Bug                                                                                                                                                                             | Lane                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Android _Modifier_ from a slip or ticket opens the line on another screen's month                                                                                               | `home`                                    |
| _Annuler_ hidden behind _À faire_ after _C’est fait_                                                                                                                            | `home`                                    |
| Android Point: undoing the last answer leaves the week done                                                                                                                     | `point`                                   |
| Savings at 0 € can't receive a transfer                                                                                                                                         | `contracts`, `comptes`                    |
| _Corriger le solde_ on a loan's adjustment, and an archived account's address, say _Ce compte n’existe plus_                                                                    | `comptes`, `ledger-rows`                  |
| Android: refund kept on a bill line; blank month; blank archived account in the editor                                                                                          | `ledger-add`                              |
| Android: account field shows the first account for a line on the default one (B1); _Archiver_ offered on an archived line (B7)                                                  | `plan-web` (`LineFields`), `plan-android` |
| Restoring one line restores its whole group (B2); _Monter_ / _Descendre_ no-ops (B3)                                                                                            | `contracts`, `plan-web`                   |
| **Wrong amount, silently:** in Add, the Activité editor and _Nouvel abonnement_ on web, typing `12+3,50` gives 123,50 € and `1.234,56` gives 1,23 € (still so on the Keel base) | `fields`, first                           |
| Dialogs lose typed text on browser Back, some on Escape; a double click opens a sheet then closes it, or opens another À venir month                                            | `shell`, `comptes`, `horizon`             |
| Plan's leave question puts the focus on _Abandonner_; web Activité's _Supprimer_ is not red, as every other menu's is                                                           | `gaps`                                    |
| A purchase with a description and no name (seen on both apps) shows as _Dépense hors plan_ in Comptes and _Sans nom_ in Rapports (to reproduce: maybe older rows only)          | `comptes`, `lookback`                     |
| **Android: holding a line in _C’était quoi ?_ saves the expense** on release (AN-36); add.md says a hold does nothing there                                                     | `ledger-add`, first                       |
| Android: the launcher shortcut, or Android closing the app, drops a typed amount without asking (AN-39, AN-40)                                                                  | `ledger-add`                              |
| Android: from a pot, choosing the pot in _Vers_ says _Choisis deux endroits différents_ instead of swapping (AN-47)                                                             | `comptes`                                 |
| Subscription sheets drop typing (B4); _Netflix_ refused beside _Netflix famille_ (B5); reminder on a last payment (B6)                                                          | `horizon`                                 |
| Web sign-out from the locked and revoked pages leaves the local copy and says nothing of unsent changes (B4)                                                                    | `keys`                                    |
| Stale device list (B1), _Suivant_ in the 12 words (B2), blank word (B3), step 1 of sync off silent (B5), _à jour_ after a failed pull (B6)                                      | `keys`, `shell`                           |

**Not taken:** an archived account still receiving automatic payments, Rapports' whole-month link and Point's overdraft are fixed on Keel. A web backup that Android can't restore is a data bug the to-do audit session is raising with the owner.

## Waves

1. **Wave A, no Keel file:** `keys`, `setup`, `plan-web`.
2. **Wave B:** `contracts`, then `comptes`, `point`, `home`.
3. **Wave C:** `shell`, `fields`, `ledger-rows`, `ledger-add`.
4. **Wave D:** `plan-android`, `horizon`, `lookback`, then the gaps the hands-on passes added.

**Android first.** The motion session handed over Android's screens in `19c3abf9` (merged as `2e6b2b12`; its tests pass, nothing seen on a device) and not yet the web's. Waves B to D therefore run in two passes: Android on that base, then the same rows on web from its web hash. A decision that both apps share (menu items, their order, words, when an item is disabled) goes in `packages/shared` in the first pass, so the second only draws it. `home` and `point` are one Android lane.

**Rules from the motion session for the folders it hands over** (Android Home and Comptes at `115f05fb` on `motion-round`), to repeat in each lane's brief:

- A new row in a list is a keyed child of the existing `RowMotion`.
- A new write goes through the same path (`home/store-writes.ts`, `account-sheet-save.ts`) or passes `{ beforeEmit: noteOwnChange }` from `ui/own-change.ts`; otherwise it fades like a sync.
- Something that appears goes inside `Reveal`, a value that changes inside `CrossFade`. No hand-written transition.
- `FormError` opens by itself: no `Reveal` around it. A new Android page needs an `Arrival`, or `ui/system/arrival-coverage.test.ts` fails.
- `/reports` has under 1 KB left of its first-load limit, everything in the shared web shell included.
- Android `ui/system` and `ui/objects` stay the motion session's: a lane sends it what it needs. Android lanes start from its next hash, web lanes from its web hash; Android `ui/plan` and web `ui/plan` come back to this round when it says so.

Waves B to D start from the merged base, and wait for the motion session's commit on each folder it is editing (Home, Comptes, Add, Activité, Android Plan). Within a wave, no two lanes own the same file. One review per lane, then fixes. Targeted tests and typecheck while building; the full gate once, at the end. A browser test that opens a dialog on Réglages calls `openSettings(page)` from `e2e/fixtures.ts`.

## Owner decisions, 23 December

Relayed by the coordinating session. The owner's words: "Yes, Keel first", then "Proceed" to the ship order and to the recommendations below. The docs that said otherwise are updated ([prototypes](../../design/prototypes/README.md#actions-added-after-the-locks)).

- **Ship order: Keel, motion, actions.** This round may build on `motion-round`, merging only the commits its session says are ready. Its branch and worktree are not edited. Merged so far: `2cea52bc` (Android Home, Comptes, Plan, Add, Activité, and the web's shared helpers; not checked on a device; one known red test, `ui/kit-literals`, fixed in its next hash). The web screens are not ready there yet.
- **Build:** Point's _Nouvelle ligne_ among the lines offered (HZ-87, `point`); Comptes' planned rows open their line (AC-46, `comptes`); keep the loan payment just tried, shown only once the amount changed (AC-29, `comptes`); a _Hors plan_ purchase in Clôture's _en détail_ opens its operation (HZ-65, `lookback`); Home's _Opérations_ on the bars of a past month not closed yet (TD-28, `home`); Abonnements' _Juste cette fois_ when a price went up (PL-78, `horizon`); launcher shortcuts for _Revenu_ and _Virement_ (LG-37, `shell`).
- **Don't build:** a `+` key on the keypad (LG-03, TD-70); _Repartir de zéro_ with sync on (SY-14), dropped from the docs; editing several operations at once, for later.
- **Leave as they are:** the matrix's other `owner` rows. One that turns out to matter comes back as a question.

## Questions for the owner

Added after the hands-on web pass, not part of that answer. The owner approved all four on 24 December, and a fifth with them (Android's Add); built the same day, see [The owner's four, and Android's Add](#the-owners-four-and-androids-add-24-december).

1. **A transfer started from a pot** (WB-61, AC-71, LG-28) takes money out of the pot today, on purpose. Recommended: start towards the pot, and add a button that swaps _De_ and _Vers_.
2. **Add: once a new name is typed, the lines leave the list** (WB-59) and only _Créer_ and a small _Ligne…_ stay. Recommended: keep the lines under _Créer_.
3. **Escape with nothing changed** (WB-49) closes Activité's editor and not Plan's; the docs disagree. Recommended: it closes both.
4. **Android's line editor, with unsaved changes:** archiving or deleting the line leaves at once and drops them. Recommended: ask _Abandonner les modifications ?_ first.

## Motion report

Against `motion-round` `2888c61f`.

- **Decisions:** 221 files recorded: 127 `extend`, 88 `reuse`, 6 `unchanged`. No new shape of movement: what appears, leaves or changes uses the motion round's shared parts.
- **New IDs:** `accounts.refresh.pull-to-refresh`, `accounts.swipe.delete-a-past-row`, `accounts.pot.hold-to-step`, `activity.slip.duplicate`. **Extended:** `check-in.finish.terminer-the-weekly-review`, `plan.changes.show-all`, `plan.lines.show-not-started`. Each reuses an approved movement on another object.
- **Checks:** `motion:check`, `motion:build` and `motion:test` pass (86 samples, full and reduced motion, light and dark).
- **Seen:** on an Android emulator, debug build, the end states listed under [The emulator pass](#the-emulator-pass-24-december). On web, end states through the browser specs.
- **Found there:** a ticket that arrived on Accueil stayed shut until the app restarted (`system/fold.tsx`, a strip's frame at a width of 0). Fixed in `3b356273`; the motion round has taken it.
- **Gaps:** 148 receipts say their revision was not watched. No verdict on smoothness, haptics or timing; no phone, no TalkBack, no Safari.

## Outcome

### Wave A and the shared contracts (23 December)

On `actions/act-fields`, over Keel `4c8e2f1e` and motion `2cea52bc`. Each lane had one review, one round of fixes and a second review; the round session fixed what was left while merging. The shared contracts had a further review of the account and pot deletions.

**What a person can now do**

- **12 words, unlock, pairing (`keys`):** paste the whole phrase into a field, go from word to word with _Suivant_, be told which word is blank or unknown, and sign out from the locked, revoked and missing-key pages with the right warning.
- **Setup and Réglages (`setup`):** go back and come again without losing what was typed; remove a pot or a line; read why a step can't go on.
- **Plan (`plan-web`, web and the free Android files):** the same line and group menus by right click, hold and ⋮; duplicate, rename, move, skip this month, take money from another line; open a line in a new tab; create a group, a pot or an account from its picker without losing the form; find ended and archived lines and groups.
- **Shared, not on a screen yet (`contracts`):** rename and delete a tag; delete an account or a pot made by mistake; restore one line of an archived group; undo a plan save; type a sum.

**Not built, or on one app only**

- SY-27, the device list kept offline: Android only. On web it stays while the page is open, not after an offline reload; keeping it would mean storing device names in clear in the browser.
- _Annuler_ on _Désarchiver_ and on deleting an archived line: `plan.restore` now exists, so `plan-android` and `gaps` can offer it.
- The setup removal snackbar covers _Marge prévue_ while it changes (web): `gaps`.
- A backup or export snackbar may sit behind the web's data-home page (`sync-mode/data-home.tsx`): `shell`, to check in a browser first.

**Known limits, accepted**

- An APK of 2800 or older can read but not edit an operation whose pot was deleted elsewhere, or that still holds a deleted tag, until it is updated. A balance adjustment on a deleted pot can't be corrected.
- The first month's opening is one record. Two devices that each delete a different duplicate account before they sync keep one of the two amounts in it, and an account deleted on one device but edited later on the other comes back without its amount. An account whose balance or kind was changed after setup by a second device still in setup is taken out at its new value.
- A browser that holds several Pockets' copies and never opened this version before being removed signs out without deleting them.
- Setup: a group created on another device while step 4's draft is kept shows twice; step 6 keeps an amount typed before the line changed (it is on screen); a reload outside the setup pages drops the draft without asking.

**Checked:** both typechecks, lint, and the touched folders' tests on the merged tree (web: keys, setup, plan, pocket; Android: data, account, setup, plan, keys; shared: commands, keys). **Not checked:** browser tests on the merged tree (held while Keel's gate runs), any device, TalkBack. `motion:check` still lists 99 files, all from the motion merge.

**Cost:** wave A used 12 agents and 2.1 M tokens in 1 h 51.

### Waves B1 and C1 (23 December)

On `actions/act-fields`, over motion `a6b43c54`. Four lanes side by side: `act-comptes` and `act-today` (Android only), `act-rows` and `act-add` (both apps), each with one review, one round of fixes and a second review.

**What a person can now do**

- **Comptes (Android):** hold an account or a pot for its menu, or press ⋮ (a loan: ⋮): order, copy the balance, create a pot, put money in or take it back, add an expense or an income on it, delete with _Annuler_; type a pot's monthly amount or hold − and +; keep the loan payment just tried; change an account's type; add a loan's payment later; swap a transfer's two sides; open a planned row's line; swipe a past row away or hold it for the operation's menu; undo an edit, an archive and a restore.
- **Accueil (Android):** correct a transfer's amount, then _C'est fait_; take _Plus tard_ back; see what changed after a close; open a past month's operations from its bars; Back returns to the current month first.
- **Point de la semaine (Android):** open the purchases it lists, make a line for one, open the week's operations, undo the last answer.
- **Activité (both apps):** one menu on every operation (repeat, refund, change its line, split, go to its line or account, correct, delete) by hold or right click; rename and delete a tag; search a day; each year's total in a long search; add on the line and month shown; ↓ into the results, ⌫ to delete and open in a new tab on web.
- **Add and the editor (both apps):** refund a past purchase; make a line without losing the amount; open on an account or on a past month's day; known names under _Nom_, tags that follow the typing; an edit can count for any month. On Android, what is typed is kept for 24 hours when the app goes away, and cleared at sign-out.
- **C'était quoi:** holding a line never saves the expense any more.

**Fixed by the round session while merging:** the draft kept in Add was not cleared at sign-out; a tag renamed beside an open form blocked its saving; a new pot's undo could empty the pot and then be refused; a week left while its last answer was being saved was never closed; a detail of _D'où vient ton reste_ opened the wrong month for an account with its own month start; a monthly amount under 10 € now says why it can't be kept (_Indique au moins 10 €_).

**Left for the next lanes**

- Android, `act-wire` (shared parts the motion round has now freed): TD-22, TD-26, TD-27, TD-39, AN-09, WB-66, SY-32, a hold on loans and on Accueil's account rows (AC-18), _Autre montant_ on Comptes' own transfer (AC-03), LG-68, and the operation's menu on the Point.
- Web: `comptes`, `home` and `point` from the shared rules. _Autre montant_ must not be added to a slip's `more.choices`: web takes any choice on a transfer as _Ignorer_.
- AN-02 is not built: the design says a coming month's figure is text, and a test holds it.

**Known limits, accepted**

- Android 12 and older show no message after _Copier le solde_, only a vibration.
- Comptes' planned rows are pressable at their locked height, under 48 dp.
- _Annuler_ on the Point is gone once the page is left: a done week can't be reopened.
- A split amount typed in Activité's sheet on web is dropped without asking when the sheet is closed.

**Checked:** three typechecks, lint, `motion:test`, and the touched folders' tests on the merged tree. Browser tests on the merge with motion `281d1dc4`: every spec of the screens touched passes. They found one fault, now fixed: the line's ⋮ cut the month's name in Activité's header, so under 390 px that page's header buttons take a second row (**a change to how a line's page looks on a phone; the owner may object**). **Not checked:** any device, TalkBack.

**Cost:** 16 agents and 3.1 M tokens, 1 h 37 side by side.

### Waves D2 and D3 (23 December)

On `actions/act-fields`, over motion `58c36544` (its last web fixes). Four lanes side by side: `act-comptes-web` and `act-today-web` (web), `act-horizon` and `act-lookback` (both apps), each with one review, one round of fixes and a second review.

**What a person can now do**

- **Comptes (web):** the same menus as Android, by ⋮ or a right click; type a pot's monthly amount or hold − and +; keep the loan payment just tried; open a planned row's line; delete a past row by swipe, _Suppr_ or its menu; change an account's type; add a loan's payment later; turn a transfer round; undo an edit, a removal, an archive and a restore; delete an account made by mistake during setup.
- **Accueil (web):** open a slip's detail from _À faire_; correct a transfer's amount; take _Plus tard_ back; open what _D'où vient ton reste_, _Hors plan_ and an account's payments name; change an automatic payment for this month only; Enter adds in _Tester un achat_.
- **Point de la semaine (web):** open the purchases it lists, make a line for one, open the week's operations and a ticket's line; Escape returns to the week.
- **À venir (both apps):** a month's figures open on the lines, pots and loans they are made of, and a name opens its line; choose the month from a list; make a savings account without losing the project; a saved project's month opens. On web, Back finds the month and the place left.
- **Abonnements (both apps):** a menu on every row; its payments; _Juste cette fois_ when a price went up; open a stopped one; make another one beside a similar name; pull to refresh on Android.
- **Rapports (both apps):** a line, a purchase, a habit's plan line, _N autres_ and the late purchases open what they name; _Restes du mois_ opens that month's close; Prévoir's figure is typed.
- **Clôture (both apps):** a bill's date and account; the pot's share typed; make a pot when there is none; open a _Hors plan_ or a late purchase, the pot, the reports and the current month; one _Annuler_ for all the bills.
- **Every sheet with a form on web** asks before what was typed is lost.

**Fixed while merging:** two lanes had each written a leave guard for the web's sheets; one stays (`useSheetDraft`). A day refused by the date field was saved as the last valid one, in Clôture's and in Accueil's bill sheet: _Valider_ now goes back to the field. A subscription's menu broke the page when it was first opened offline. Enter in a new subscription's name chose the existing bill and dropped the price typed. _Annuler_ after _Désarchiver_ ignored a change made since. Escape on an open list asked to leave the sheet. A full finger swipe never deleted an operation in Activité on web. On a phone, a page reached with Back from a line's form, Clôture or an operation had no dock and no room under it: the page left is kept hidden, and its mark still counted (`useShownMark`; the rule is from 17 December, so production most likely has it too).

Back pressed right after _Continuer l'édition_ dropped the new question. Back before Plan had finished opening left the page without its dock.

**Checked:** lint and typechecks; shared 3470, Android 4489 (2 skipped) and web 2537 unit tests; 17 browser specs (408 tests). **Not checked:** a device, the emulator, TalkBack, Safari, the full gate.

**Cost:** 16 agents, 2 957 029 tokens, about 2 h 13 side by side.

**Follow-ups, not built**

- A price changed in Plan from a given month does not record the price before, so _Passé de…_ can be missing on that subscription (`line.patch` with a scope; `future.save` does record it).
- In setup, an account in use says _Sinon, archive-le_, and setup has no archive action.
- The only default account can't be deleted: `settings.patch` can't clear it.
- _Copier le solde_ on web gives no confirmation: no approved word for it.

**Known limits, accepted**

- _Comptes archivés_ closes after each restore on web, so that its _Annuler_ can be reached.
- Rapports' date bound on web is approximate at the edge of a month for an account with its own month start.
- Some rows of Rapports and Clôture on Android keep their locked height, under 48 dp.
- _Juste cette fois_ is offered when a price went up, not down (PL-78 as decided).

### Waves D4 and D5 (24 December)

Over motion `800d58df` (two faults in Safari's engine). Three lanes side by side: `act-gaps` (web Plan), `act-shell` and `act-amounts` (both apps), each with one review, one round of fixes and a second review.

**What a person can now do**

- **Plan (web):** undo _Désarchiver_, for a line or a group, and the deletion of an archived line; restore one line of an archived group alone; open a month's own amount from its row; make an account from a purchase's picker. Enter on an amount that can't be read says why. The focus comes back after _Annuler_.
- **Navigation (web):** Back closes the open dialog and leaves the page where it was; swipe the whole month heading; the dates open the month list, which closes when dragged down; the current item goes back to the top; the wordmark goes to Accueil; the sidebar stays as it was left; Pocket can be installed; each account, pot and setup step has its page title.
- **Sync (both apps):** open what waits to be sent; retry the first step of turning sync off; a failed pull no longer reads _à jour_; on web, an export's message shows over the data home.
- **Android, needs a native build, never compiled:** launcher shortcuts _Revenu_ and _Virement_; a text shared to Pocket opens Add with its words, and its amount when it names one; Android's notification settings open Réglages.
- **Amounts:** type a sum on web, and paste one in both apps: _12+3,50_ reads 15,50 and _1.234,56_ reads 1 234,56. The text stays as typed, with its total under it. A pasted text that is no amount says why, and nothing is saved until the field is edited.
- **Android's forms:** hold the big amount to paste; type on a real keyboard in Add; _Suivant_ goes from field to field and _Terminé_ ends; a new object opens on its first empty field.

**Ruled while merging:** _Supprimer_ is red and last, after a divider, in every menu (system-components.md, and what every Android menu does). The inventory said "no red" on a wrong reading; Plan keeps its red and web Activité takes it. 02-color.md now says so.

**Known limits, accepted**

- _Annuler_ copies the records just before the write: a change synced in that instant would be put back to the older one. The web's `run` gives no place in the store's queue to read them.
- A shared text where a number stands before an amount with a space (_Virement 1 234,56 €_) leaves the keypad empty rather than guess.
- When Pocket is the first page of the tab, a Back that leaves the site can't be held.
- In WebKit's test build, a right click on a Plan row once showed no menu item. Not traced: to look at in Safari.
- One digit pasted from Android's own menu counts as a key press.

**Checked.** `e64b2b09`, before `act-amounts`: lint and typechecks; shared 3483, Android 4506 (2 skipped) and web 3504 unit tests; 23 browser specs (478 tests). `0c8cd862`, with it: shared 3485, Android 4558 (2 skipped), web 3572. `559ebfd3`, with motion's final Android code (`21f3fd28`): Android 4568 (2 skipped). The browser specs are still owed on `0c8cd862` and later: Docker stopped answering during the run and took the test database with it. **Not checked:** a device, the emulator, a native build, TalkBack, Safari, the full gate.

### Wave D1 (24 December)

The last wave, Android only, over motion `21f3fd28`: `act-wire` (what the shared parts now allow) and `act-plan-android` (Plan's lines do what they do on web). Each had one review, one round of fixes and a second review.

**What a person can now do on Android**

- **Accueil:** press an expense under _Hors plan_ to open and file it; press a payment in an account's sheet; hold an account or a loan for its menu; change an automatic payment for one month alone, with _Annuler_; swipe across a slip without pressing it.
- **Comptes:** another amount on a transfer to make; hold a loan; a pot's money in the editor's menu.
- **Plan:** hold a line for the web's menu (duplicate, move, rename, take from another line, skip this month, its group); see every change and the lines that start later, and open one on its month; make a missing group or account from the form; undo a save that changed several months, a provision or a purchase; see a way out of a plan too tight. An editor left untouched follows a change made on another device.
- **Point and setup:** hold a purchase for its menu; remove an account or a loan added by mistake; a refused paste holds its amount back.
- **Everywhere:** an action that can't be used now stays in its menu, off, with why under it.

**Not built:** AN-02 (the design says it is text); first focus on the first of the 12 words (`src/keys/WordFields.tsx`). PL-49 and PL-72 have no web version.

### The emulator pass (24 December)

Debug build, Android emulator, the example budget, a local server. The native code compiled the first time. Tried by hand:

- _Revenu_ and _Virement_ shortcuts and a shared text, with the app open and closed; Android's notification settings open Réglages. A link never replaces an entry being typed, as written in patterns.md.
- Menus on Accueil, Comptes, Plan, Activité, Abonnements and the Point; the longest at 200 % text; dark.
- Archive, a held **+**, a line's new amount, a swipe to delete, a month-only amount, a skipped payment, a purchase deleted from the Point: each done, then undone, with the figures back.
- Pasting _12+3,50_ and _bonjour_ in a line's amount; searching _12/12_; _Rembourser_; _Séparer une partie_ opened.

Two faults, both fixed and seen again: the arriving ticket (above), and a menu taller than the screen that hid its last item (`6cf98bcb`).

**Not tried by hand:** Clôture, setup, turning sync on, pairing, TalkBack, a real phone.

### In short

664 things a person might try were listed: 229 already worked, 240 were to build (7 of them on the owner's word), 17 came with Keel, 29 repeat another row, 10 are the system's own. 56 are not worth it, 52 were already refused by the spec or the owner, and 31 stay the owner's to decide. Of the 240, AN-02 isn't built and SY-27 is on Android only. Every row has its verdict in [matrix.md](../../../AUDIT/actions/matrix.md).

**Known limits, accepted**

- On phones under 390 px, a budget line's page in Activité has a two-row header.
- _Juste cette fois_ shows only when a price went up. A price changed with a scope doesn't keep the earlier price.
- Setup says _Sinon, archive-le_ and has no archive action. The only default account can't be deleted.
- Setup's line sheet closes before the question about its operations: cancelling there loses what was typed.
- _Copier le solde_ says nothing on web; _Comptes archivés_ closes after each restore.
- Some locked Android rows are under 48 dp. Android sheets show a pasted sum as its total at once, Add as pasted.

## Gate

**The gate of what shipped, `55b05887` (24 December, 12:14 to 12:55).** `main` (`ecb6a570`, then `e12ac4b8`) and Keel's `9cbdc765` merged in.

- Full `pnpm verify --docker` on `9d166588`, two workers each: every step passed but the browser suite, 702 passed, 1 failed, 56 skipped. The failure, `setup-edits.spec.ts:162` at 1280 px, was the test's: it clicked _Annuler_ while the closing sheet's own was still there. It now waits for the sheet, as its neighbours do.
- On `55b05887` itself (`9d166588` plus that test and `main`'s three admin files): the quick checks, web build, production images with migration and start, and `jobs.test.sh` pass; `setup-edits.spec.ts` ten times over, 98 of 98. **The whole browser suite was not run again on it.**
- An earlier try on `3f0afe86` stopped at an Android typecheck error left by the merge of `main`: typecheck right after a merge, even a clean one.

**This morning, before the merges, every step had passed on `f3f3ab96` (24 December), but not in one `pnpm verify --docker` run.** Two full runs failed on a Mac loaded by other work (load 55 to 77 on 12 cores). The two steps left were then run one after the other, with fewer workers: same tests, commit and database (Postgres 18).

| Step                                                                                               | Result                       | Run                      |
| -------------------------------------------------------------------------------------------------- | ---------------------------- | ------------------------ |
| Install, tokens, `motion:check`, migrations, lint, stress parts, typecheck, web build, no dev door | pass                         | both full runs           |
| Production Docker images, migration and start                                                      | pass                         | second                   |
| Motion previews, Android bundle                                                                    | pass                         | second                   |
| Unit tests: shared 3493, Android 4668 (2 skipped), database 40, tokens 80, admin 19                | pass                         | second                   |
| Unit tests: web                                                                                    | 3579 pass                    | alone, 3 workers         |
| Browser suite, every spec                                                                          | 703 pass, 0 fail, 56 skipped | alone, 2 workers, 31 min |

**Skipped:** the 54 of `finish-shots.spec.ts` and 1 of `objects.spec.ts` only take screenshots (`E2E_SHOTS`); 1 of `auth.spec.ts` needs `next dev`.

**What failed in the two full runs,** each passing since, alone and in the complete runs above:

- `activity.spec.ts:37` (both runs): 30 s limit. Its trace is slow from end to end, the server alone taking 10 s to start; in the complete run it takes 3.5 s.
- `add.spec.ts:529`: waited 5 s for a row; 5 of 5 alone.
- `rehearsal.test.ts`: 120 s limit; 3 of 3 alone.
- `spending-bar-reveal.wiring.test.ts` and `leave.wiring.test.ts`: the tests' own fault, a fixed 60 ms and 250 ms delay. `35a289cb` makes them wait on what the page shows. Each goes red when the behaviour it checks is broken on purpose.

**After `f3f3ab96`** only those two test files and docs changed; both files pass on `35a289cb`.

**Before that, without Docker,** the same script was rehearsed on `dc4ccd23`. It found a mistake in `add-shortcuts.spec.ts` (a hold on Add took the last hold's fading shortcuts for the new ones), since fixed. A focus check in `accounts.spec.ts` failed once there; it has passed in every run since, and the cause was not found.

## Shipped

**24 December 2026, on the owner's word ("Fully ship"): `main` and production `55b05887`, APK 3535.** The web backup fix (`9cbdc765`) is in it. Web live at 12:57, APK at 13:04. Backup before the deploy: `/opt/pocket-backups/pocket-20261224-115709.sql.gz`.

**Checked in production:** health, version and build hash; every table's row count the same before and after (129 records, 2 devices); no error in the web log; the sign-in page in Chromium and WebKit; the published APK's checksum and version, and its start on an emulator, signed out.

**Not checked:** anything signed in, on the web or on a phone; the update from inside the app; a text shared to the release APK.

**Found, older than this round (since 15 December, `dabd8f46`):** on the web, _Continuer avec Google_ does nothing. `Referrer-Policy: same-origin` (`apps/web/next.config.ts`) hides the origin from Google, which answers 400. With `strict-origin-when-cross-origin`, tried in a test browser only, the button loads and the window opens. Browsers already signed in are not affected. Not fixed here.

The steps as they were planned:

**What goes out.** The tip of `actions-round`, a fast-forward of `main` (`ecb6a570`, Keel and motion, live since 24 December 12:09 with APK 3359): this round's commits, plus `9cbdc765`.

- **Database, server, admin console:** nothing changes. No migration.
- **Stored data:** no new field. The backup file a browser saves changes format, to the one Android already restores (APK 3359 too); the new app also opens the earlier ones.
- **Android:** the native part changes (`plugins/incoming-intents` and `quick-add-shortcut`: shared text, notification settings, launcher shortcuts), so the phone needs the new APK. The two versions can be used side by side meanwhile.

**Steps.** From a clean worktree with `main` checked out, not the shared checkout.

1. **The devices first.** On the phone and in each browser, open Pocket online and wait until nothing is waiting to be sent. Export the budget as JSON from Réglages: the server only holds it encrypted, so this is the one readable copy.
2. **Before the deploy.** `curl -fsS https://pocket-app.fr/api/health` should report `ecb6a570`, and `/api/app/release` gives the published version code. If production is on another commit, stop: this section compares with `ecb6a570`.
3. **Merge and push.** `git merge --ff-only actions-round`, then `git push origin main`. If `main` has moved, stop: the merge is a new commit and needs the gate again.
4. **Deploy the web.** `./deploy/deploy.sh`. It keeps the running image as `:previous`, builds, takes a backup (a failed one stops the deploy) and restarts the web. Note the backup's name.
5. **Check the web.** The script checks the version and the build hash. Then, signed in: Accueil's figure and the balances are those from before; an expense added is there after a reload, and _Annuler_ takes it away; no error in the web container's log.
6. **The APK, straight after.** `./deploy/publish-apk.sh` builds from the deployed commit; its version code is `git rev-list --count HEAD`. On the phone, update from inside Pocket, let it sync, and compare Accueil with the web. Then: hold Add, open a row's menu, share a text to Pocket. Reload every open browser tab.

The admin console is not part of this. Keel's changes to it are on `main` since its release and not deployed ([operations](../../admin/07-operations.md)).

**Going back.**

- **Web:** no migration, so [deploy/README.md § 6](../../../deploy/README.md), first case: put `pocket-web:previous` back. Do not restore the database: it would lose what was synced since, and each device keeps its own budget anyway.
- **Phone:** Android refuses a lower version code, so the old APK can't be published again. Revert on `main` in a new commit, deploy it, then publish: the count is higher and the phone takes it.
- **Data:** nothing to undo. A web backup saved by the new version is in the format APK 3359 already restores.

### The owner's four, and Android's Add (24 December)

Branch `actions/owner-four`, from `claude/sans-date-round-7d781c` (`dd8d90fc`). Shipped on 24 December with [release 2](2026-12-24-release-2.md): production `2d75a1e1`, APK 3575.

- **Transfers:** _Virement_ on a pot puts money in, as _Mettre de l'argent_. _Inverser le sens_ (`swap_vert`) sits beside _De_ and _Vers_ in Comptes' sheet and in Add, on both apps, and keeps the amount. Not in Activité's edit of a transfer.
- **Add, a new name:** it did not keep the lines before. They now stay under _Créer « Pressing »_, up to eight, only when nothing matches what is typed. A tap saves the typed name and its emoji on that line, as _Ligne…_ does.
- **Plan, web:** Escape closes the editor and puts the focus back on its row; with changes it asks first.
- **Android's line editor:** archiving or deleting (a line, or its one-line group) asks _Abandonner les modifications ?_ first when something changed.
- **Android's Add:** _Pas encore acheté, à prévoir…_ opens the form over Add, as on the web. Cancelled, everything typed is still there. Saved, Add closes with _Ajouté au plan de janvier_ and _Annuler_.

**Motion report.** Base `dd8d90fc`; 11 files recorded, all reusing approved IDs (`controls.button.press`, `controls.select.show-the-choice`, `add.select.choose-transfer-source-and-destination`, `add.search.type-a-name-or-line`, `controls.dialog.close-an-edited-form`); no new movement. `motion:check` and `motion:test` pass. End states only: Chromium at 360, 390 and 1280 px, and an Android emulator (API 37, debug build). Gaps: movement not watched, no animations-off pass, no phone, TalkBack or Safari.

**Checked:** typechecks, lint, the unit tests of the folders touched, and the browser specs `comptes-actions`, `add`, `accounts`, `plan`, `plan-instalments`, `plan-rollover` and `add-shortcuts`. On the emulator: all of the Android changes by hand, among them a save on a line under _Créer_ in dark mode, and the planned purchase closed by Back, the back swipe, a tap outside and a drag down. The full gate ran with release 2.
