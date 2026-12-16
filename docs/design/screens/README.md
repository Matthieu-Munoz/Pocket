# Screens

**Required for UI changes** — [Motion workflow](../motion/README.md) · [Offline previews](../motion-library.html) · [Coverage and implementation owners](../motion/coverage.md)

One file per screen: what it answers, how it's laid out on Android and web, what it shows and how each number is computed, every state, interactions, motion, accessibility and copy. Screens use the foundations (01 to 09), the components in [pocket-controls.md](../components/pocket-controls.md), [system-components.md](../components/system-components.md) and [pocket-components.md](../components/pocket-components.md), and the [patterns](../patterns.md). They link to those rather than restate them. Numbers and rules come from [02-concepts.md](../../spec/02-concepts.md); the screen list and platform split from [04-v1-scope.md](../../spec/04-v1-scope.md).

## Screen inventory

| Screen                                                                                | File                                                     | Android route                                                                                        | Web route                                                                    | Android              | Web                |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------- | ------------------ |
| Sign-in (_Connexion_), first run, the owner's migration (local-first)                 | [sign-in.md](sign-in.md) (replaces [login.md](login.md)) | `/sign-in`, `/first-run`                                                                             | `/connexion`                                                                 | yes                  | yes                |
| The 12 words (_Mots de récupération_), the recovery kit (local-first)                 | [recovery-phrase.md](recovery-phrase.md)                 | `/phrase`                                                                                            | `/phrase`                                                                    | yes                  | yes                |
| Adding a device (_Ajouter un appareil_), the web's unlock pages (local-first)         | [pairing.md](pairing.md)                                 | `/pair`                                                                                              | `/unlock`                                                                    | yes                  | yes                |
| Devices (_Appareils_), revoke and key rotation (local-first)                          | [devices.md](devices.md)                                 | `/devices`                                                                                           | `/settings` (section)                                                        | yes                  | yes                |
| Synchronisation: the section, on and off, the data home (local-first)                 | [sync.md](sync.md)                                       | `/settings` (section), `/sync/off/[step]`                                                            | `/settings` (section and dialog)                                             | yes                  | yes                |
| App lock (_Verrouiller Pocket_) (local-first)                                         | [app-lock.md](app-lock.md)                               | `/lock`                                                                                              | none                                                                         | yes                  | no                 |
| Backups (_Sauvegarde chiffrée_), restore (local-first)                                | [backup.md](backup.md)                                   | `/restore`                                                                                           | none                                                                         | yes                  | no                 |
| Setup (_Premiers pas_)                                                                | [setup.md](setup.md)                                     | `/setup/[step]`                                                                                      | `/setup/[step]`                                                              | yes                  | yes                |
| Home (_Accueil_)                                                                      | [home.md](home.md)                                       | `/(tabs)/index`                                                                                      | `/`                                                                          | yes                  | yes                |
| Add (_Nouvelle dépense_), edit                                                        | [add.md](add.md)                                         | `/add` (modal)                                                                                       | `/add` (dialog; page on compact)                                             | main place           | yes                |
| Activity (_Activité_), transaction detail                                             | [activity.md](activity.md)                               | `/(tabs)/activity`, `/transaction/[id]`                                                              | `/activity`, `/activity?tx=<id>`                                             | yes                  | yes                |
| Plan: lines, line editor, group editor, overrides, instalment, set-aside              | [plan.md](plan.md)                                       | `/(tabs)/plan`, `/plan/line/[id]`, `/plan/group/[id]`, `/plan/instalment/new`, `/plan/set-aside/new` | `/plan`, `/plan?line=<id>`                                                   | simple form          | main place         |
| Accounts (_Comptes_), account / pot / loan detail, correct balance, pending transfers | [accounts.md](accounts.md)                               | `/(tabs)/accounts`, `/accounts/[id]`, `/pots/[id]`, `/loans/[id]`                                    | `/accounts`, `/accounts/[id]`, `/accounts/pots/[id]`, `/accounts/loans/[id]` | yes                  | yes                |
| Weekly check-in (_Point de la semaine_)                                               | [weekly-check-in.md](weekly-check-in.md)                 | `/check-in`                                                                                          | `/check-in`                                                                  | yes                  | yes                |
| Month close (_Clôture_), closed month summary                                         | [month-close.md](month-close.md)                         | `/close/[month]`                                                                                     | `/close/[month]`                                                             | yes                  | yes                |
| Ahead (_À venir_): coming months                                                      | [ahead.md](ahead.md)                                     | `/(tabs)/plan?view=ahead`                                                                            | `/ahead`                                                                     | yes                  | main place         |
| Ahead: year grid (_Vue année_)                                                        | [ahead.md](ahead.md#web-layout-year-grid)                | none                                                                                                 | `/ahead/year`                                                                | no                   | yes                |
| Reports (_Rapports_)                                                                  | [reports.md](reports.md)                                 | none                                                                                                 | `/reports`                                                                   | no                   | yes                |
| Subscriptions (_Abonnements_)                                                         | [subscriptions.md](subscriptions.md)                     | `/subscriptions`                                                                                     | `/subscriptions`                                                             | yes                  | yes                |
| Settings (_Réglages_), export                                                         | [settings.md](settings.md)                               | `/settings`                                                                                          | `/settings`                                                                  | yes (with reminders) | yes (no reminders) |

Every screen that shows a month accepts `?month=YYYY-MM` (the month a budget month _starts_ in). Web list-detail selections are in the URL so a reload keeps them ([List-detail on web](../patterns.md#list-detail-on-web)).

This follows [What runs where](../../spec/04-v1-scope.md#what-runs-where): both apps log offline and local notifications are Android only; the year grid and reports are web only; everything else exists on both, with Plan simpler on Android.

## Navigation map

### Android

Four destinations in the floating [navigation dock](../components/system-components.md#navigation-dock), with the [Add button](../components/pocket-controls.md#add-button) (the 56dp brand pocket) beside it on all four tabs, always for a new expense (D9, D38). The top-level header says which month; the dock says where ([bars spec](../../superpowers/specs/2026-12-09-bars-design.md)).

```
Launch ─► Setup (first run, resumable) ──► Home
                                            │
 ┌──────────────┬───────────────────────────┼──────────────────────────┬───────────────────────┐
 Accueil         Activité                    Plan                       Comptes
 │               │                           [Lignes | À venir]         │
 ├ ✻ Réglages    ├ row ► Transaction detail  ├ Lignes                   ├ Virements à faire
 ├ slip ►        │   └ Modifier ► Add (edit) │  ├ line ► Line editor    │  └ C’est fait
 │  Clôture      ├ swipe ► delete + undo     │  │   └ Changer pour un   ├ account ► Account detail
 │  Point de la  ├ search, filters           │  │     mois (sheet)      │  ├ Corriger le solde
 │  semaine      └ ⋮ Faire le point          │  ├ group ► Group editor  │  └ Virement ► Add (virement)
 │  Comptes                                  │  ├ ⋮ Ajouter ► menu:     ├ pot ► Pot detail
 ├ hero ► breakdown sheet                    │  │   Nouvelle ligne,     │  └ Payer avec cette poche ► Add
 ├ line row ► Activité (filtered by line)    │  │   Paiement en         └ loan ► Loan detail
 ├ upcoming ► Line editor / Valider sheet    │  │   plusieurs fois,
 ├ Prendre sur une autre ligne ► Move sheet  │  │   Provision, Nouveau groupe
 ├ Hors plan ► Activité (hors plan)          │  └ ↻ ► Abonnements ► Line editor
 └ month heading ► Choisir un mois           └ À venir ► month row ► Plan (that month)

Beside the dock, on every tab:
  + (Add button)                               ► Add (new expense)

Outside the tabs:
  Notification « Une dépense aujourd’hui ? »  ► Add
  Notification « Le point de la semaine »     ► Weekly check-in
  Notification « Novembre est terminé »        ► Month close
  Launcher shortcut « Dépense »                ► Add ► Home
```

Detail screens push on the stack with predictive back; Add is a modal route that grows out of the Add button ([Transitions between screens](../06-motion-haptics.md#transitions-between-screens)). The dock and the Add button are hidden on every pushed screen (Add, details, setup, month close, the check-in), because the tabs sit under the root stack; Android back pops them.

### Web

[Web sidebar](../components/system-components.md#web-sidebar) at expanded widths, [navigation rail](../components/system-components.md#navigation-rail) at medium, on compact the same header and [navigation dock](../components/system-components.md#navigation-dock) as Android, with the same four items and the Add button beside it. On compact, the other pages are reached as on Android: _Réglages_ from Home's `settings` icon, _À venir_ from Plan's segmented button, _Abonnements_ from Plan's `autorenew` icon, and _Rapports_ from Plan's overflow menu (compact web only). The Android app downloads from the sidebar's or rail's _App Android_ item, or below 600px from the _Télécharger l’app Android_ link that ends every page ([Web sidebar](../components/system-components.md#web-sidebar)).

```
┌──────────────────┐
│ ⌓ pocket         │   mark + wordmark in Encre
│ [ + Ajouter ]    │ ► the Add button (wide pocket): Add dialog (medium and up); compact uses the pocket beside the dock, full page
│                  │
│ Accueil          │ ► Home: slips, pocket, lines │ À venir, Comptes
│ Activité         │ ► list-detail: list │ transaction detail (inline edit)
│ Plan             │ ► list-detail: groups and lines │ line editor
│ À venir          │ ► [Les mois à venir | Vue année]
│ Comptes          │ ► list-detail: accounts, pots, loans │ detail
│ Rapports         │ ► two reports, stacked
│ Abonnements      │ ► reading page
│                  │
│ Synchronisation  │   only while offline, above App Android
│ App Android      │ ► downloads the APK (/pocket.apk)
│ Réglages         │ ► reading page (pinned to the bottom)
└──────────────────┘
Month close and weekly check-in open from Home's slips and from links; they keep the sidebar.
Setup hides it.
```

## What waits on Home

Home shows everything that waits for you as slips in the pocket's mouth, one per thing, the first one with its button. Order and copy: [home.md](home.md#what-waits). Offline is never one of them: the header's range line says _hors ligne_ ([Offline and sync](../patterns.md#offline-and-sync)).

## Main flows

### Log an expense (under five seconds)

```
Home ──tap  + ──► Add ──type 42,50──► tap Courses (optional) ──tap ✓──► Home
                   │                   account switches to                 Courses' bar shortens;
                   │                   Carte titres-restaurant             the figure rolls only
                   │                                                       if the plan is passed
                   └─ no line tapped ► saved as Hors plan (never forced)
Offline: same path; queued; snackbar « Enregistrée sur le téléphone… »
```

### A bill that waits for a tap

```
Before the day: Électricité is a ticket in « À venir », à valider
10 déc.: it is a slip on the pocket, « Électricité, 68 € aujourd’hui »
Home ──Valider──► sheet: 68 filled in, type 71,20 ──Valider──► the slip goes into the pocket,
                                                                the figure settles (−3,20 €),
                                                                snackbar « Électricité validée : 71,20 € »
Rent, loans, subscriptions (automatique on) log themselves; highlighted once in Activité.
```

### Spend from a pot

```
Add ──Payé avec la poche Voyage──► save 180 €
   ├─ expense on Compte courant, not counted in Reste à dépenser
   └─ pending transfer Livret A → Compte courant « 180 € à reprendre »
          │
Slip « Reprendre 180 € » on Home / Comptes « Virements à faire »
          └──C’est fait (after moving it at the bank)──► transfer recorded, « Virement noté »
```

### Overspending, calmly

```
Home: Sorties, hatched, « dépassé » ──tap──► « 20 € de trop, 80 € sur 60 € »
   └──Rattraper──► « Rattraper 20 € »: Cadeaux 105 €, Courses 90,70 €… ──tap Cadeaux──►
          month overrides: Sorties 80 €, Cadeaux 130 € (décembre only); Reste +20 €
A short month: « Il manque 52,15 € », slip « Le mois est trop juste » ──Choisir──► « Trouver 52,15 € »
```

### Before buying something

```
Hold or hover + ──► Tester un achat ──type 550──► « Pas ce mois-ci, il manquerait 42,15 €. En janvier, oui. »
   ├─ Ajouter au plan ──► the line form, filled in ──► Plan
   └─ C’est déjà acheté ──► hors plan, with Annuler
```

### Weekly check-in

```
Sunday 19:00 notification / slip on Home (Sun 19:00 → end of Monday)
   └──► Check-in: week total, weekly lines ─► hors plan to tidy (tap a line chip)
        ─► next week's bills ─► optional balance check ─► Terminer ─► back
```

### Month close

```
5 déc. notification « Novembre est terminé » / slip on Home
   └──► [0. À régler] ─► 1. Novembre en chiffres ─► 2. Reste du mois 126,40 €
        ─► choose: Mettre dans une poche (Voyage, pending transfer) │ Garder pour décembre
        ─► 3. Clôturer novembre ─► « Novembre clôturé. Virement à faire : 126,40 €. »
        ─► Home (décembre: Cadeaux sur 150 €, Reporté de novembre in the breakdown)
Negative leftover: Garder pour décembre (lowers it) │ Couvrir avec une poche
```

### First run

```
Launch ─► 1. Début du mois ─► 2. Comptes ─► 3. Poches ─► 4. Groupes
       ─► 5. Lignes (margin preview) ─► 6. À venir (hero preview) ─► Commencer ─► Home
Each step saves; leaving resumes at the first unfinished step (« Reprendre les premiers pas »).
```

### Change one month of the plan

```
À venir ─► Mars 2027 (Home, future month) ─► line ─► Changer pour ce mois seulement ─► amount ─► Enregistrer
Year grid (web) ─► cell ─► Changer pour ce mois seulement ─► same sheet
```

## Example data

Every wireframe uses one consistent set of figures so the screens can be checked against each other and against the formulas. They follow the [Example data](../components/pocket-components.md#example-data) table in the component spec, which is canonical (groups, colors and icons are listed there).

- **Today:** jeudi 10 décembre 2026. Pocket in use since juillet 2026. Start day: the 5th. Budget month _Décembre_: 5 déc. → 4 janv. (31 days; 26 days left including today; 4 days left this week).
- **Novembre:** closed on samedi 5 décembre. Leftover 126,40 € sent to the Voyage pot (the transfer was done on lundi 7 décembre). On mardi 8 décembre a 12 € hors plan expense dated 3 décembre was added, so novembre shows _Modifié après clôture : −12 €_ and the 12 € are carried into décembre. [month-close.md](month-close.md) shows that close as it happened on 5 décembre.
- **Income (2 580 €):** Salaire 2 400 € (reçu le 5), Titres-restaurant 180 € on the meal-voucher card (reçu le 5). Both settled.
- **Bills (1 188,48 €):** Loyer 780 € (le 5, automatic, paid), Électricité 68 € (le 10, _à valider_, confirmed later that day at 71,20 €), Téléphone 15,99 € (le 12, subscription), Netflix 13,49 € (le 15, subscription), Prêt auto 216 € (le 10, automatic: it logged itself this morning; ends mars 2028), Prêt étudiant 95 € (le 15, ends décembre 2027). Yearly: _Stockage en ligne_ 29,99 € le 20 mars (subscription); _Assurance auto_ 350 € le 30 juillet, paid by its provision.
- **Savings (329,17 €):** Voyage 200 € (le 5, until juin 2027), Épargne générale 100 € (le 5), Provision assurance auto 29,17 € (versé le 28, _à valider_; 350 ÷ 12 rounded up, started in août 2026 so twelve payments are in before the bill).
- **Spending lines:** Courses 35 € a week (155 € in décembre) on the meal-voucher card, Carburant 80 €, Sorties 60 €, Coiffeur 25 €, Cadeaux 120 € with rollover (30 € carried from novembre, so 150 € in décembre), Animaux 40 €.
- **Spent so far in décembre (294,70 €):** Courses 64,30 € (22,00 € this week), Sorties 80,00 € (20 € over), Carburant 50,00 €, Cadeaux 45,00 €, Animaux 12,90 €, Coiffeur nothing, Hors plan 42,50 € (3 expenses).
- **Carried into décembre (+18 €):** Cadeaux rollover +30 €, novembre's change after close −12 €.
- **Home:** available 2 580 + 18 − 1 517,65 − 294,70 = 785,65 € (committed = 1 188,48 + 329,17 = 1 517,65; never shown), still planned on the lines 277,80 € (Courses 90,70, Carburant 30, Coiffeur 25, Cadeaux 105, Animaux 27,10), _Reste à dépenser_ = **507,85 €**, _19,53 € par jour_ (÷ 26, rounded down), _78,13 € jusqu’à dimanche_ (× 4 ÷ 26, rounded down).
- **Accounts:** Compte courant 1 482,35 € (default); Livret A 6 200,00 € holding three pots, Voyage 1 800,00 € (objective 3 000 € in juin; 180 € _à reprendre_), Épargne générale 4 080,00 €, Provision assurance auto 116,68 €, and 203,32 € unassigned; Carte titres-restaurant 143,50 €; Espèces 40,00 €. Loans: Prêt auto 3 240 € left (fin mars 2028), Prêt étudiant 1 235 € (fin décembre 2027).
- **Pending:** one transfer, _180 € à reprendre de la poche Voyage_ (train tickets paid with the pot on 1er décembre).

The instalment _Ordinateur_ (4 × 300 €, le 8, novembre 2026 to février 2027, 2 paid) illustrates the instalment components and the creation form in [plan.md](plan.md#instalment-purchase) only. It's left out of every baseline figure (hero, Activity, margins, reports); counting it would lower décembre's hero by 300 €.

## Wireframe conventions

| Glyph                   | Means                                                                                                            |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `(◎)`                   | Group avatar (circle, group color)                                                                               |
| `┊◎┊`, `┊…┊`, `┊⇄┊`     | Dashed avatar or outline: planned or pending (due item, hors plan, pending transfer)                             |
| `⌓`                     | Pocket-shaped pot avatar                                                                                         |
| `⊟`                     | Account avatar                                                                                                   |
| `↯`                     | `bolt`: automatic. `◷`: `schedule`, _à valider_                                                                  |
| `✻` `⌕` `✎` `⊗` `⋮` `↻` | Icons `settings`, `search`, `edit`, `delete`, `more_vert`, `autorenew` (wireframes use text glyphs, never emoji) |
| `░░░`                   | Highlighter (`pocket.highlight`), one per screen                                                                 |
| `▓▓▓░░░`                | Progress fill and track. `│////` plan mark then overspend stripes                                                |
| `[ Label ]`             | Button. `▾` select or menu. `‹ ›` month capsule. `▌…◀` selected row (web)                                        |
| Annotations             | Right of the frame, after the border                                                                             |

Wireframes show structure and real content, not exact spacing; spacing and sizes come from [04-layout.md](../04-layout.md).

## Strings

Every string these screens use is in [09-content.md](../09-content.md#copy-library), screen-specific ones under [Screen copy](../09-content.md#screen-copy).

## Decisions

Settled by the owner in December 2026; the screen files follow them.

1. **What waits on Home** is a stack of slips, one per thing ([Slip](../components/pocket-objects.md#slip)). It replaced the single banner on 16 December 2026 (D44).
2. **Due items at close:** the first step, _Toujours à valider_, lists them; _Continuer_ is always enabled and anything left counts as _Pas ce mois-ci_ ([month-close.md](month-close.md#step-1-toujours-à-valider-only-when-needed)).
3. **Leftover:** one choice for the whole amount in v1 (one pot, or kept for next month).
4. **Pot balance while money is owed back:** the pot shows the bank's figure with _à reprendre_ under it; the savings account shows what the bank shows.
5. **Changing the start day** takes effect from the next budget month; the current month keeps its dates ([settings.md](settings.md#start-day)).
6. **_Épargné_ in reports:** savings-line transfers plus leftovers sent to a pot at close. A leftover kept for next month doesn't count.
7. **Password recovery:** not needed: the password and login were removed on 8 December 2026; Google sign-in replaces them ([sign-in.md](sign-in.md)), and the budget itself is recovered with the 12 words ([recovery-phrase.md](recovery-phrase.md)).
8. **Plan offline on Android:** editable, as everything else: each write is saved in the phone's own store and sent later (local-first; the older read-only rule is gone).
9. **Before-Pocket day-to-day total** (_replaced by owner round 4: the month starts from today’s balances, [setup.md § Step 6](setup.md#step-6-what-is-still-to-come)_)**:** one amount is enough (it counts as hors plan in the first month); _Détailler par ligne_ stays optional.
10. **Activity day totals:** spending only, bills included (expenses − refunds that day), income added as _… entrés_, transfers excluded.
11. **Plan's adds.** The Add button beside the dock always adds an expense, on Plan too (D38). Every expanded group in Plan ends with a visible text button _Ajouter une ligne_ for that group (also in the group header's overflow), in a quiet style: icon and label in `onSurfaceVariant`, not `primary`. Each group sits in its own container, and the containers, not the add buttons, separate the groups (owner's decision on the [visual hierarchy audit](../../audits/2026-12-11-visual-hierarchy.md), P6; setup's step 5 uses the same style); the adds that belong to no one group (_Nouvelle ligne_, _Paiement en plusieurs fois_, _Provision_, _Nouveau groupe_) open from its `more_vert` menu ([plan.md](plan.md#android-layout-lines)).
12. **Home on another month:** the way back is the back-to-now accessory _Revenir à décembre_ above the dock (Android, web compact); on web medium+ the month row ends with the text button _Revenir à décembre_ (D38, [home.md](home.md#interactions)).
13. **Home's second column on web:** from 840 of content, 1.3 : 1 ([home.md](home.md#wide-layout-web), D42 to D46; it replaced the 400px side pane).
14. **Start day sheet:** one full-width _Enregistrer_ on Android, no _Annuler_; a dialog with _Annuler_ on web medium+ ([settings.md](settings.md#start-day)).
15. **Month close buttons on Android:** _Continuer_ and _Clôturer [mois]_ are Medium, full width, always enabled (except offline); no split of the leftover in v1 ([month-close.md](month-close.md)).
16. **Year grid cells** open Activity (real) or the line editor (planned) directly, with no popover; closed months show current figures ([ahead.md](ahead.md#web-layout-year-grid)).
17. **Ordinateur is illustration only.** The instalment example (4 × 300 €, 2 paid) shows the instalment components and the creation form; it stays out of every example figure (_Reste à dépenser_ 507,85 €, Activity, margins, reports) ([Example data](#example-data)).
18. **Year grid example figures** that come from no single source (septembre's _Marge prévue_ 587; _Sorties_ 52 and _Hors plan_ 37 in septembre, 55 and 41 in octobre) are illustrative and stay as drawn ([ahead.md](ahead.md#web-layout-year-grid)).
19. **One word for saving a form.** The set-aside form, like every full-screen form, ends with _Enregistrer_, not _Créer_ ([plan.md](plan.md#set-aside-provision)).
20. **Month close has three steps** (_Toujours à valider_, _Lignes_, _Reste du mois_) and no summary step: step 3 shows the leftover and the close button, and the close snackbar says what happened ([month-close.md](month-close.md)).
21. **Projection chips are documented generically.** _Voyage atteint 3 000 €_ stays as the example of the _[poche] atteint [montant]_ chip even though it never fires in the example data (Voyage ends at 2 820 € in juin) ([ahead.md](ahead.md)).
22. **Spoken planned amounts drop the second unit:** _80 euros dépensés sur 60 prévus_, not _sur 60 euros prévus_. The first amount gives the unit, and the sentence stays short for TalkBack. With no first amount the unit stays: _Coiffeur, rien dépensé sur 25 euros prévus._ ([10-accessibility.md](../10-accessibility.md#money)).
