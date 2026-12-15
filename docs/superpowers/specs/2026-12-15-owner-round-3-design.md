# Owner round 3: design

Approved by the owner on 15 December 2026, in the conversation that tested the deployed app (APK 1461). Four fixes, before v1 ships. Lines marked _builder's call_ were filled in while writing this down.

**Intent.** Pocket follows how the owner's money really moves, with no rules to learn: setup is quick, every drawer reads whole, an expense is one thing, and an account can have its own month.

## Approaches

| Question                  | Considered                                                                                                                                                                                                                                                                        | Picked    |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Charge / dépense courante | **A. Merge:** one _Dépense_, then how it is paid. **B. Rename** to _Dépense fixe_ / _Dépense variable_: smaller, but the person still picks a type first                                                                                                                          | A (owner) |
| An account's month        | **A. The account holds its own start-day history; each line and row reads its account's calendar; month keys stay shared.** B. A separate budget per account: splits _Reste à dépenser_, which stays one figure. C. A start day per line: the same setting repeated on every line | A         |
| The 12 words              | **A. One screen, no check.** B. Keep the check, optional: still a step that says "we don't trust you"                                                                                                                                                                             | A (owner) |

## 1. The 12 words

- One screen: the words are **visible at once** (no _Personne ne regarde ?_), the warning, _Imprimer le kit de récupération_, then **_C’est noté_**. In the first run, _Plus tard_ is beside it.
- _C’est noté_ marks them noted and goes on to where the check used to lead: _Premiers pas_ or Home, or the backup that asked for the words.
- The three-word check is gone everywhere: first run, Réglages, _Changer mes mots_, the first backup, both apps. `/phrase/verify` redirects to `/phrase`.
- Home's reminder leaves on _C’est noté_ or on printing the kit. Réglages reads _Notés_ instead of _Vérifiés_, and the words can be read again there.
- **Accepted trade-off:** a copying mistake is no longer caught. The words stay readable in Réglages on the phone or browser that keeps them.
- Typing the 12 words to open a budget on a new device is unchanged.
- Copy: _Écris-les sur papier, dans l’ordre. Ils rouvrent ton budget si tu perds ton téléphone._ The warning and the hint stay word for word.

**Not in scope:** _Où garder ton budget ?_ and the six budget steps of _Premiers pas_.

## 2. Drawers

- Every sheet and dialog on both apps, checked at 100 % and 200 % text with long names and long lists: no text cut, nothing under the navigation bar, and what is too tall scrolls with its title and button in view.
- The owner's cropping isn't reproduced yet. One cause is already visible in the code: the month list's height leaves no room for _Revenir à ce mois-ci_, so its end is about 40 dp too low when another month is on screen. Five other sheets have no scroll.
- One shared container for the sheets that aren't forms, so the rule lives in one place (_builder's call_).

## 3. One _Dépense_

- _Genre_ offers **Revenu, Dépense, Épargne**. _Dépense_ then asks _Quand ?_:
  - **À date fixe**, _Loyer, abonnements : retiré du reste à dépenser dès le début du mois._ It has its day (_Prélevé le_), _Abonnement_, _Payé avec une poche_.
  - **Au fil du mois**, _Courses, essence : retiré quand tu dépenses._ It has _Par semaine_ and its day, and _Report_.
- Section and figure titles: _Charges_ → **Dépenses à date fixe**; _Dépenses courantes_ → **Dépenses au fil du mois**. In a list of terms that are all expenses, the short forms _À date fixe_ and _Au fil du mois_ may stand.
- **No figure changes and no line is converted:** the stored kinds stay `bill` and `spending`; only what the person sees and answers changes.
- _Builder's call:_ a new line in a group named _Abonnements_ starts on _À date fixe_ with _Abonnement_ on; in _Logement_, on _À date fixe_. Anything else starts on _Au fil du mois_, as today.

## 4. An account's own month

**Setting.** An account's form (not loans) gets _Début du mois_: **Comme le budget** (default) or a day, 1 to 31, with a live sentence: _Décembre ira du 2 décembre au 1er janvier._

**Which calendar.**

- A line follows its default account's month. With no default account, the budget's.
- A transaction on a line follows the line, whichever account pays. With no line, the account that paid.
- A month chosen by hand (_Compte pour_) always wins.
- Months keep their names across accounts, so _décembre_ is one plan, one close, one _Reste à dépenser_.

**Example** (budget on the 5th, vouchers on the 2nd): vouchers' December runs 2 December → 1 January and plans 5 Wednesdays (2, 9, 16, 23, 30) instead of 4; January runs 2 January → 1 February and plans 4 (6, 13, 20, 27), the 3 February one going to February.

**When a change applies.** From the current month. Closed months never change. So:

- if the month before is closed, the current month keeps its first day and only its end moves (the new day starts next month);
- the same when the current month is the first one in Pocket and its start would move later, since the days before would belong to no month (save back to the budget's own day, which applies at once: those days were before Pocket's first month);
- transactions of open months that Pocket had placed by itself are placed again; those moved by hand, _avant Pocket_ ones and any in or into a closed month stay.

**One occurrence a month.** A dated line has one occurrence in each month, as today. If a change shortens a month so that the line's day isn't in it, the line isn't planned in that month (the budget's own start day keeps its rule). If a change lengthens a month so that the day comes twice, the second one isn't planned (_builder's call_; it can be logged by hand).

**Screens.**

- **Home**, on the current budget month: a line whose account is already in another month shows that month's progress and due items, with the month's name in its meta (_janvier_). Earlier items still to validate stay. The hero, its days and its figures stay the budget month's.
- **Line page, Plan, _Compte pour_, automatic entries, the weekly check-in, coming months, the close:** all read the line's own month.
- **Activity** shows _Compte pour janvier_ whenever the month differs from the budget month of that date, so a 3 January grocery is explained.
- **Close:** a month can be closed once it is over for the budget **and** for every active account with its own month. The sentence, Home's reminder and the notification use that later day.

## Constraints

- Money stays integer cents. Both apps read the same shared functions.
- No database migration: records are sealed, and the account gets a field with a default. An app older than this round that edits an account drops its month, so both apps ship together.
- With no account setting, every figure is identical to today's.
- French copy in [09-content.md](../../design/09-content.md), the concepts in [02-concepts.md](../../spec/02-concepts.md), each screen's doc: updated with the code.

## Failure even if it works

- _Reste à dépenser_ changes for someone who sets nothing.
- A closed month moves.
- The same voucher income or rent counted twice, or lost, across a change of day.
