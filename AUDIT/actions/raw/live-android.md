# live-android (AN): the app used by hand, 23 December 2026

The round session then set the verdicts against the inventories and the owner's decisions; `same: ID` is a row already in the matrix, built by its lane with what was seen here. The counts and *Top gaps* below are the tester's.

**How:** debug build (main checkout's `app-debug.apk` of 17 Dec, no native change since), JavaScript from this worktree through Metro, a disposable `-read-only` run of the API 37 emulator, local server on its own database, dev sign-in, example world from `pocket://dev/seed-local`. Driven with adb; what a press did was read from uiautomator dumps and a few screenshots.

**Read with care:**

- The Mac was overloaded (load 60 to 280). Pocket stopped responding twice and Android itself crashed once. The Java stacks taken during the second freeze showed an idle main thread, so I blame the emulator, not the app. That is a judgement, not proof.
- A uiautomator dump makes the app believe a screen reader is on, which changes some parts (the pocket stops swiping). Swipes were done without a dump just before.
- The seeded Pocket does not belong to the test account, so sync was refused all along. The slip _97 modifications pas envoyées_ and the header's _non envoyées_ come from that setup, not from a bug.

"Android today" is what I saw. Code references are only given where I opened the file. Web is `-` (not looked at).

## Accueil

| ID | Element | What a person tries | Web | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| AN-01 | Another month (January, November) | Back | - | Leaves the app (seen from both months); reopened, it shows December | Back to the current month first, then leave | `build`: _Revenir à décembre_ is on screen, Back should do the same | M | S |
| AN-02 | Future month: figure _582,35 €_, _18,78 € par jour_ | Press | - | Nothing. The same places open a sheet in December | The calculation, as in December | `build`, smaller than AN-01 | L | M |
| AN-03 | _Reste à dépenser_, pace row | Press, hold | - | _D’où vient ton reste_, _Ton rythme_. A hold on the figure opened the pace sheet once, probably because the list was still moving | - | `there` | - | - |
| AN-04 | Rows of _Ton rythme_ | Press | - | Nothing | Nothing | `no`: a reading table | - | - |
| AN-05 | Line bars | Press; hold | - | Press opens it in place (what is left, six months, _Ajouter_, _Opérations_). Hold does the same as a press | - | `there` | - | - |
| AN-06 | Line bar | Swipe sideways | - | Nothing | Nothing | `native`: row swipe is delete only | - | - |
| AN-07 | Title _Dépenses au fil du mois_ | Press | - | Nothing | Nothing | `no`: a title | - | - |
| AN-08 | Slips | Press the one behind; press the front one; _et 2 autres_ | - | Comes to the front; its detail (_Modifier_, _Pas ce mois-ci_); the _À faire_ list | - | `there` | - | - |
| AN-09 | Slip | Swipe it away | - | A swipe to the right across the front slip opened its sheet, as a press would | Nothing | `build`: a swipe should cancel the press. Seen once | L | S |
| AN-10 | Pocket | Swipe; dots | - | Turns the page; account rows open their path to 4 January | - | `there` | - | - |
| AN-11 | _À venir_ ticket | Press; hold | - | Its sheet with _Valider_; hold does the same | - | `there` | - | - |
| AN-12 | Account card, pot | Press | - | Account path sheet; the pot's page | - | `there` | - | - |
| AN-13 | + button | Hold | - | _Revenu_, _Virement_, _Tester un achat_ | - | `there` | - | - |
| AN-14 | Active tab; pull down; swipe the heading; heading | - | - | Goes to the top; refresh indicator shows; changes month; month sheet | - | `there` (whether a pull reached the server was not established) | - | - |
| AN-15 | Closed month's figure | Press | - | Opens its Clôture page | - | `there` | - | - |
| AN-16 | _Modifié après clôture : −12 €_, under that figure | Press | - | Nothing | The late changes | `build`: it names a change and doesn't show it from there. I did not look for the list inside Clôture | M | S |

## Activité and the operation page

| ID | Element | What a person tries | Web | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| AN-17 | A line chosen in the bar | Back | - | Goes to Accueil; the choice is still on when you return | Clears the choice first | same: LG-40. Tester: `build`: activity.md § Interactions, "Back and Escape return through the active layer" | M | S |
| AN-18 | A line chosen | Press the active tab | - | The choice stays | Clears it, or only goes to the top | `no`: _Tout afficher_ is visible; settle with AN-17 | L | S |
| AN-19 | A line chosen | Press + | - | An empty _Nouvelle dépense_, tall key _Suivant_: the line is not carried | The line already set | same: LG-42. Tester: `build`: add.md gives this for the filtered list's own _Ajouter_ | M | S |
| AN-20 | _Courses il reste 52,70 €_ on that view | Press | - | Nothing | The line's page in Plan | same: LG-43. Tester: `build` | M | S |
| AN-21 | Total _Dépensé au fil du mois_, day title, day total | Press | - | Nothing | Nothing | `no`: the bar and rows below are the detail | - | - |
| AN-22 | _Revenus_, _Factures et prêts_, _Virements_ | Press | - | _Factures et prêts_ opened its operations; the other two were not pressed | - | `there` | - | - |
| AN-23 | Operation row | Hold | - | Opens it, as a press does. No menu | Quick actions (_Refaire aujourd’hui_, _Supprimer_) | same: LG-79. Tester: `build`, for the lead to weigh: all are two presses away in ⋮ | M | M |
| AN-24 | Operation row | Swipe left; right; short | - | Deletes, _Dépense supprimée_; nothing; nothing. TalkBack: a _delete_ action on the row (`ui/activity/TransactionRow.tsx:141`, read, not tried with TalkBack) | - | `there` | - | - |
| AN-25 | Search | Type, Back twice | - | First closes the keyboard, then returns to Activité | - | `there` | - | - |
| AN-26 | Operation ⋮ | Refund this purchase | - | Only _Refaire aujourd’hui_, _Séparer une partie_, _Supprimer_ | _Remboursement_ with its line, account and name filled in | same: LG-57. Tester: `build`: today it is retyped through Add | H | M |
| AN-27 | Amount on the page | Type `12+3,50` | - | Accepted as text, then _Indique un montant_ | 15,50 € | same: LG-02, PL-41. Tester: `build` | M | M |
| AN-28 | Amount | Type letters, three decimals | - | `1234,567abc` stays in the field; I did not try to save it | Refused or cleaned | `no` action beyond AN-27's | L | S |
| AN-29 | Keyboard | Enter on the amount; Tab | - | Enter checks the amount; Tab goes to _Nom_ | - | `there` | - | - |
| AN-30 | Line picker, search _Pressing_ | Create the missing line | - | _Aucune ligne pour « Pressing »_ and nothing to press (`ui/add/sheets.tsx:604`) | _Créer la ligne « Pressing »_ | same: LG-17. Tester: `build`: the brief asks for it | H | L |
| AN-31 | Date; Compte; Étiquette; _Plus d’options_ | Press | - | Today, yesterday, another date; accounts; new tag in place; _Compte pour_, _Payée avec_, _Type_, _Émoji_, _Note_ | - | `there` | - | - |
| AN-32 | Changes not saved | Back | - | _Abandonner les modifications ?_ | - | `there` | - | - |

## Ajouter

| ID | Element | What a person tries | Web | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| AN-33 | Amount | Press or hold it, to paste | - | Nothing | _Coller_ | `build`: no way to paste an amount here | M | M |
| AN-34 | Hardware keyboard | Digits, Enter | - | The digits are lost and the on-screen keyboard opens over the keypad | Digits go to the amount, Enter is _Suivant_ | same: LG-10. Tester: `build`: rare on a phone | L | M |
| AN-35 | Keypad | Third decimal; hold _Effacer_ | - | Ignored; clears all | - | `there` | - | - |
| AN-36 | A plain line in _C’était quoi ?_ | Hold, to see choices | - | **Saves the expense** on release | Nothing saved | `build`: only named rows have a hold (`ui/add/WhatStep.tsx:203`), and here a hold writes to the budget | M | S |
| AN-37 | Search field | Type a name, Enter | - | Saves the first row (_Créer « boulangerie »_), with a message | - | `there` | - | - |
| AN-38 | Amount typed | Back; turn the phone; change type | - | Asks first; amount kept; amount kept | - | `there` | - | - |
| AN-39 | Amount typed | The launcher shortcut's own link | - | Opens an empty Ajouter, the typed amount gone with no question | Keep the draft | `build` with AN-40 | M | M |
| AN-40 | Amount and refund typed | Android kills the app in the background | - | Ajouter opens again, empty and as an expense. (It had been opened by the shortcut link, which probably explains why Ajouter came back) | The draft is back | `build`: brief, "state kept after the app being killed" | M | M |

## Plan

| ID | Element | What a person tries | Web | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| AN-41 | Line row | Hold | - | Opens it, as a press does | Reorder or a menu | `no`: ⋮ › _Déplacer_ exists; plan.md's agent settles it | L | M |
| AN-42 | Line page | + and −, choose _Dès décembre_ or _Décembre seulement_ | - | Works, shows _Marge de décembre_ | - | `there` | - | - |
| AN-43 | Months on the line page | Press the _nov._ bar | - | Nothing | That month's operations | `build` | M | M |
| AN-44 | _Groupe_ list on a line | Make a new group | - | Existing groups only in what the dump showed; I did not scroll | _Nouveau groupe_ | same: PL-31. Tester: `build` if the code agent confirms it is missing | M | M |
| AN-45 | Group sheet | _Terminé_ on the keyboard after a new name | - | Nothing saved, the sheet stays | Saves | `build` | L | S |
| AN-46 | Unsaved line or group | Back | - | Asks first | - | `there` | - | - |

## Comptes, an account, a pot

| ID | Element | What a person tries | Web | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| AN-47 | _Virement_ from a pot | Put 50 € in | - | Opens as pot → account. No button to turn it round. Choosing the pot in _Vers_ gives _Choisis deux endroits différents_; _De_ must then be changed too (hint: `ui/accounts/account-sheet-model.ts`, `samePlace`) | Choosing the other side's place swaps the two, plus a swap button | `build` | H | S |
| AN-48 | Pot's page | Put money in | - | Only in ⋮ › _Virement_ | A visible way to add | `owner`: a button changes the locked page | M | S |
| AN-49 | Pot's big figure | Press | - | Nothing | Nothing, or _Virement_ | `no` | L | S |
| AN-50 | _1529 euros 87 en tout_ | Press | - | Nothing | Nothing | `no`: the rows above are the sum | - | - |
| AN-51 | Account row | Hold | - | Opens it | - | `native` | - | - |
| AN-52 | Account page, a payment to come (tried on _Électricité_) | Press | - | Nothing. On Accueil the same bill opens its detail | Its detail with _Valider_ | same: AC-46, approved on 23 December: it opens its line. Tester: `build`: same object, two behaviours | H | M |
| AN-53 | Account page, past row | Press; swipe left | - | Opens the operation; swipe does nothing, while Activité deletes | Same swipe | `build` | M | S |
| AN-54 | _Corriger le solde_ | Type, Back | - | Asks first | - | `there` | - | - |
| AN-55 | _Virement_ with an amount | Back | - | Asks first | - | `there` | - | - |

## The rest

| ID | Element | What a person tries | Web | Android today | Expected | Verdict and reason | Value | Size |
|---|---|---|---|---|---|---|---|---|
| AN-56 | Another app | Share _12,40 Carrefour_ to Pocket | - | Pocket is not in the list (_unable to resolve Intent_) | Ajouter with 12,40 and Carrefour filled in | same: SY-76. Tester: `build`: the brief asks for it | M | M |
| AN-57 | Launcher icon | Hold | - | One shortcut, _Dépense_ (from `dumpsys shortcut`) | _Revenu_, _Virement_ too, as + offers | same: LG-37. Tester: `build` | L | S |
| AN-58 | `pocket://point`, `pocket://ajouter` | Open | - | Point, then Back to Accueil; Ajouter. Point was tried with the app already running | - | `there` | - | - |
| AN-59 | `pocket://cloture` | Open with every past month closed | - | Stays on Accueil | - | `there`: nothing to close | - | - |
| AN-60 | Sheets | Press outside; drag down; Back | - | All three close | - | `there` | - | - |
| AN-61 | _Montant de la facture_ | Type, Back | - | Asks first | - | `there` | - | - |
| AN-62 | Réglages | _Début du mois_, Back | - | Sheet opens, Back closes it | - | `there` | - | - |

**Counts:** 24 `build`, 27 `there`, 8 `no`, 2 `native`, 1 `owner`, 0 `rejected`.

## Everyday tasks

"Presses" leaves out typing digits and letters.

| Task | Way | Presses | Where it failed first |
|---|---|---|---|
| A purchase from yesterday | + · amount · _Suivant_ · _Date_ · _Hier_ · the line | 5 | Nowhere |
| Fix a wrong line | Activité · row · _Ligne_ · line · _Enregistrer_ | 5 | Nowhere |
| Refund for a purchase | + · amount · _Suivant_ · _Remboursement_ · line | 4 | Looked for it in the purchase's ⋮ (AN-26). Stopped before saving |
| Repeat a purchase | Activité · row · ⋮ · _Refaire aujourd’hui_ | 4 | Nowhere |
| Pay a bill at another amount | Slip · _Valider_ · amount · _Valider_ | 3 | Nowhere: 71 € instead of 68, message shown |
| Move 50 € to a pot | Comptes · pot · ⋮ · _Virement_ · amount · _Vers_ · pot · _De_ · account · _Noter le virement_ | 9 | The direction (AN-47) |
| Find what was spent at one shop | Activité · search · name | 2 | Nowhere: count and total shown |
| Rename a group | Plan · a line of it · ⋮ · _Modifier le groupe_ · name · save | 6 | Plan shows no groups, so you must open a line first. Stopped before saving |
| Stop a subscription | Plan · line · ⋮ · _Archiver la ligne_ | 4 | Nowhere, but no word says "stop". Stopped at the menu |
| Correct a balance | Comptes · account · _Corriger le solde_ · amount · confirm | 4 | Nowhere. Stopped before saving |

## Top gaps

1. **AN-47** transfer into a pot: `ui/accounts/account-sheet-model.ts` and its sheet. No new command.
2. **AN-26** refund from a purchase: the operation's ⋮, opening Ajouter filled in.
3. **AN-52** a payment to come on an account page opens its detail.
4. **AN-30** create a line from the picker: `ui/add/sheets.tsx`.
5. **AN-36** a hold must not save: `ui/add/WhatStep.tsx`.
6. **AN-17, AN-01** Back goes through what is open first.
7. **AN-39, AN-40** keep the draft of Ajouter.
8. **AN-19, AN-20** a chosen line in Activité leads to adding on it and to its plan.
9. **AN-27, AN-33** sums and paste in amounts.
10. **AN-56** share text into the app.

Web files, and the shared command for each, were not looked up. AN-47's swap button would add to the sheet's resting look; choosing the other side's place would not.

## Bugs

1. **An account's rows lose the purchase's name.** Activité shows _Pharmacie_ and _Croquettes_; Comptes › Compte courant shows the same rows as _Dépense hors plan_ and _Animaux_. A new expense typed as _boulangerie_ shows its name in both. Likely cause, not confirmed: older rows keep their name in the description, which Activité falls back to and the account page does not (`packages/shared/src/ui/row-name.ts:12`). Steps: seed, Comptes, Compte courant, 9 and 10 December.
2. **A hold on a line in _C’était quoi ?_ saves the expense** (AN-36). Steps: +, 8,5, _Suivant_, hold _Courses_.
3. **Accueil came back empty, once.** Header and dock, nothing between, until the month was changed; switching tabs did not help. It followed Back from January and a relaunch. Two more tries at that did not show it again, and the Mac was overloaded. Watch for it, don't fix blind.

## Not covered

- Clôture's own steps (every past month in the example is closed); its page was only opened.
- À venir, Rapports and Abonnements as screens; loans; archived objects; the first setup.
- Point: opened, nothing pressed. Réglages: only _Début du mois_.
- The back **gesture** and its preview: only the Back key was sent.
- Paste itself, only whether a hold offers it. _Next_ between fields.
- TalkBack was never on. Only the row's delete action was read in the code.
- Landscape: the amount survived a turn; the layout was not looked at.
- Cold start on `pocket://point` and `pocket://cloture`; notifications; offline; sync; dark or large text; a real phone.
