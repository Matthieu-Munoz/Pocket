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
9. **Keel.** `keel-round` (now assembled as `keel-landing`) edits 335 files. The 16 rows it already closes are not rebuilt. Lanes are marked below: **free** touches no file Keel changes, **keel** does. Whether the keel lanes build on `main` or on `keel-landing` is the owner's choice; until then only free lanes start.
10. **`/reports` is at its 394 kB budget.** Nothing is added to a component it loads without trimming the same amount.
11. **Old installs.** A new command writes only record shapes that the shipped APK already reads (edits, archives and deletions of existing kinds). The contracts lane proves this with a test for tags, accounts, pots and lines.

## Copy

| Where                 | String                                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operation menu        | _Rembourser_, _Changer de ligne_, _Voir [ligne ou compte]_                                                                                                                          |
| Account and pot menus | _Ajouter une dépense_, _Ajouter un revenu_, _Mettre de l’argent_, _Reprendre de l’argent_, _Copier le solde_, _Ajouter la mensualité_, _Monter_, _Descendre_                        |
| Pickers               | _Nouveau groupe_, _Nouvelle ligne…_, _Créer la ligne « [nom] »_, _Nouvelle poche_, _Nouveau compte_                                                                                 |
| Plan menus            | _Voir les opérations_, _Dupliquer_, _Renommer_, _Pas ce mois-ci_, _Prendre sur une autre ligne_, _Groupes archivés_                                                                 |
| Tags                  | _Renommer l’étiquette_, _Supprimer l’étiquette_; snackbars _Étiquette renommée_, _Étiquette supprimée_                                                                              |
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

| Bug                                                                                                                                        | Lane                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| Android _Modifier_ from a slip or ticket opens the line on another screen's month                                                          | `home`                                    |
| _Annuler_ hidden behind _À faire_ after _C’est fait_                                                                                       | `home`                                    |
| Android Point: undoing the last answer leaves the week done                                                                                | `point`                                   |
| Savings at 0 € can't receive a transfer                                                                                                    | `contracts`, `comptes`                    |
| _Corriger le solde_ on a loan's adjustment, and an archived account's address, say _Ce compte n’existe plus_                               | `comptes`, `ledger-rows`                  |
| Android: refund kept on a bill line; blank month; blank archived account in the editor                                                     | `ledger-add`                              |
| Android: account field shows the first account for a line on the default one (B1); _Archiver_ offered on an archived line (B7)             | `plan-web` (`LineFields`), `plan-android` |
| Restoring one line restores its whole group (B2); _Monter_ / _Descendre_ no-ops (B3)                                                       | `contracts`, `plan-web`                   |
| Subscription sheets drop typing (B4); _Netflix_ refused beside _Netflix famille_ (B5); reminder on a last payment (B6)                     | `horizon`                                 |
| Web sign-out from the locked and revoked pages leaves the local copy and says nothing of unsent changes (B4)                               | `keys`                                    |
| Stale device list (B1), _Suivant_ in the 12 words (B2), blank word (B3), step 1 of sync off silent (B5), _à jour_ after a failed pull (B6) | `keys`, `shell`                           |

**Not taken:** an archived account still receiving automatic payments, Rapports' whole-month link and Point's overdraft are fixed on Keel. A web backup that Android can't restore is a data bug the to-do audit session is raising with the owner.

## Waves

1. **Wave A, no Keel file:** `keys`, `setup`, `plan-web`.
2. **Wave B:** `contracts`, then `comptes`, `point`, `home`.
3. **Wave C:** `shell`, `fields`, `ledger-rows`, `ledger-add`.
4. **Wave D:** `plan-android`, `horizon`, `lookback`, then the gaps the hands-on passes added.

Waves B to D wait for the owner's answer on the base. Within a wave, no two lanes own the same file. One review per lane, then fixes. Targeted tests and typecheck while building; the full gate once, at the end.

## Questions for the owner

Nothing below is built. Each has a recommendation.

1. **Build on Keel, or on `main`?** Asked by the coordinating session. Recommended: on `keel-landing`.
2. **Point: _Nouvelle ligne_ among the lines offered for a purchase** (HZ-87). A new tile on a locked slip. Recommended: yes.
3. **Comptes: planned rows (_D’ici au 4 janvier_) open their line** (AC-46). Refused on 16 December. Recommended: yes, Home's tickets do it.
4. **Comptes: keep the loan payment just tried** (AC-29), as a pot already does. Recommended: yes, shown only once the amount changed.
5. **Clôture: a _Hors plan_ purchase in _en détail_ opens its operation** (HZ-65), close to the "No links to Activité" ruling. Recommended: yes.
6. **Home: _Opérations_ on the bars of a past month not yet closed** (TD-28), today the current month only. Recommended: yes.
7. **Abonnements: _Juste cette fois_ when a price went up** (PL-78). A second button on a locked slip. Recommended: yes.
8. **Launcher shortcuts for _Revenu_ and _Virement_** (LG-37). patterns.md keeps one shortcut in v1. Recommended: yes, they match the + button's menu.
9. **A `+` key on the keypad** (LG-03, TD-70). Changes the locked keypad. Recommended: no; pasting or typing a sum works without it.
10. **_Repartir de zéro_ with sync on** (SY-14) is in the docs and in neither app. Recommended: drop it from the docs.
11. **Editing several operations at once** is _Later_ in the spec. Recommended: keep it for later.

The other `owner` rows of the matrix (30 or so small ones) are recommended as "leave as it is".

## Motion report

Written at the gate.

## Outcome

Written after each wave.

## Gate

Written at the end.
