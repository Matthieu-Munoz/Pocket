# Screens

One file per screen: what it answers, how it's laid out on Android and web, what it shows and how each number is computed, every state, interactions, motion, accessibility and copy. Screens use the foundations (01 to 09), the components in [system-components.md](../components/system-components.md) and [pocket-components.md](../components/pocket-components.md), and the [patterns](../patterns.md). They link to those rather than restate them. Numbers and rules come from [02-concepts.md](../../spec/02-concepts.md); the screen list and platform split from [04-v1-scope.md](../../spec/04-v1-scope.md).

## Screen inventory

| Screen                                                                                | File                                      | Android route                                                                                        | Web route                                                                    | Android              | Web                |
| ------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------- | ------------------ |
| Login                                                                                 | [login.md](login.md)                      | `/login`                                                                                             | `/login`                                                                     | yes                  | yes                |
| Setup (_Premiers pas_)                                                                | [setup.md](setup.md)                      | `/setup/[step]`                                                                                      | `/setup/[step]`                                                              | yes                  | yes                |
| Home (_Accueil_)                                                                      | [home.md](home.md)                        | `/(tabs)/index`                                                                                      | `/`                                                                          | yes                  | yes                |
| Add (_Nouvelle dépense_), edit                                                        | [add.md](add.md)                          | `/add` (modal)                                                                                       | `/add` (dialog; page on compact)                                             | main place           | yes                |
| Activity (_Activité_), transaction detail                                             | [activity.md](activity.md)                | `/(tabs)/activity`, `/transaction/[id]`                                                              | `/activity`, `/activity/[id]`                                                | yes                  | yes                |
| Plan: lines, line editor, group editor, overrides, instalment, set-aside              | [plan.md](plan.md)                        | `/(tabs)/plan`, `/plan/line/[id]`, `/plan/group/[id]`, `/plan/instalment/new`, `/plan/set-aside/new` | `/plan`, `/plan/lines/[id]`                                                  | simple form          | main place         |
| Accounts (_Comptes_), account / pot / loan detail, correct balance, pending transfers | [accounts.md](accounts.md)                | `/(tabs)/accounts`, `/accounts/[id]`, `/pots/[id]`, `/loans/[id]`                                    | `/accounts`, `/accounts/[id]`, `/accounts/pots/[id]`, `/accounts/loans/[id]` | yes                  | yes                |
| Weekly check-in (_Point de la semaine_)                                               | [weekly-check-in.md](weekly-check-in.md)  | `/check-in`                                                                                          | `/check-in`                                                                  | yes                  | yes                |
| Month close (_Clôture_), closed month summary                                         | [month-close.md](month-close.md)          | `/close/[month]`                                                                                     | `/close/[month]`                                                             | yes                  | yes                |
| Ahead (_À venir_): coming months                                                      | [ahead.md](ahead.md)                      | `/(tabs)/plan?view=ahead`                                                                            | `/ahead`                                                                     | yes                  | main place         |
| Ahead: year grid (_Vue année_)                                                        | [ahead.md](ahead.md#web-layout-year-grid) | none                                                                                                 | `/ahead/year`                                                                | no                   | yes                |
| Reports (_Rapports_)                                                                  | [reports.md](reports.md)                  | none                                                                                                 | `/reports`                                                                   | no                   | yes                |
| Subscriptions (_Abonnements_)                                                         | [subscriptions.md](subscriptions.md)      | `/subscriptions`                                                                                     | `/subscriptions`                                                             | yes                  | yes                |
| Settings (_Réglages_), export, log out                                                | [settings.md](settings.md)                | `/settings`                                                                                          | `/settings`                                                                  | yes (with reminders) | yes (no reminders) |

Every screen that shows a month accepts `?month=YYYY-MM` (the month a budget month _starts_ in). Web list-detail selections are in the URL so a reload keeps them ([List-detail on web](../patterns.md#list-detail-on-web)).

This follows [What runs where](../../spec/04-v1-scope.md#what-runs-where): offline logging and local notifications are Android only; the year grid and reports are web only; everything else exists on both, with Plan simpler on Android.

## Navigation map

### Android

Four destinations in the [navigation bar](../components/system-components.md#navigation-bar) (D9); the extended FAB _Dépense_ on Home and Activity.

```
Login ──► Setup (first run, resumable) ──► Home
                                            │
 ┌──────────────┬───────────────────────────┼──────────────────────────┬───────────────────────┐
 Accueil         Activité                    Plan                       Comptes
 │               │                           [Lignes | À venir]         │
 ├ ✻ Réglages    ├ FAB Dépense ► Add         ├ Lignes                   ├ Virements à faire
 ├ banner ►      ├ row ► Transaction detail  │  ├ line ► Line editor    │  └ C'est fait
 │  Clôture      │   └ Modifier ► Add (edit) │  │   └ Changer pour un   ├ account ► Account detail
 │  Point de la  ├ swipe ► delete + undo     │  │     mois (sheet)      │  ├ Corriger le solde
 │  semaine      ├ search, filters           │  ├ group ► Group editor  │  └ Virement ► Add (virement)
 │  Comptes      └ ⋮ Faire le point          │  ├ FAB Ajouter ► menu:   ├ pot ► Pot detail
 ├ hero ► breakdown sheet                    │  │   Nouvelle ligne,     │  └ Payer avec cette poche ► Add
 ├ line row ► Activité (filtered by line)    │  │   Paiement en         └ loan ► Loan detail
 ├ upcoming ► Line editor / Valider sheet    │  │   plusieurs fois,
 ├ Prendre sur une autre ligne ► Move sheet  │  │   Provision, Nouveau groupe
 ├ Hors plan ► Activité (hors plan)          │  └ ↻ ► Abonnements ► Line editor
 └ FAB Dépense ► Add                         └ À venir ► month row ► Plan (that month)

Outside the tabs:
  Notification « Une dépense aujourd'hui ? »  ► Add
  Notification « Le point de la semaine »     ► Weekly check-in
  Notification « Novembre est terminé »        ► Month close
  Launcher shortcut « Dépense »                ► Add ► Home
```

Detail screens push on the stack with predictive back; Add is a modal route that grows out of the FAB ([Transitions between screens](../06-motion-haptics.md#transitions-between-screens)). The navigation bar is hidden on Add, setup, month close and the check-in.

### Web

[Web sidebar](../components/system-components.md#web-sidebar) at expanded widths, [navigation rail](../components/system-components.md#navigation-rail) at medium, bottom navigation bar with the same four items as Android on compact ([Navigation bar](../components/system-components.md#navigation-bar)). On compact, the other pages are reached as on Android: _Réglages_ from Home's `settings` icon, _À venir_ from Plan's segmented button, _Abonnements_ from Plan's `autorenew` icon, and _Rapports_ from Plan's overflow menu (compact web only).

```
┌──────────────────┐
│ pocket           │
│ [ + Ajouter ]    │ ► Add dialog (medium and up), full page on compact
│                  │
│ Accueil          │ ► Home: banner, hero, lines, side pane (À venir, Hors plan)
│ Activité         │ ► list-detail: list │ transaction detail (inline edit)
│ Plan             │ ► list-detail: groups and lines │ line editor
│ À venir          │ ► [Les mois à venir | Vue année]
│ Comptes          │ ► list-detail: accounts, pots, loans │ detail
│ Rapports         │ ► two reports, stacked
│ Abonnements      │ ► reading page
│                  │
│ Réglages         │ ► reading page (pinned to the bottom)
│ Statut de synchro│   only when offline or failing
└──────────────────┘
Month close and weekly check-in open from Home banners and from links; they keep the sidebar.
Setup and login hide it.
```

## Home banners

Home shows at most one banner, above the hero. Priority, highest first (details and copy in [home.md](home.md#banners)):

1. **Sync failed** (Android): operations not sent after retries. The numbers may be wrong, so it beats everything.
2. **Month to close**: a past budget month isn't closed.
3. **Check-in due**: from the reminder time (Sunday 19:00 by default) to the end of Monday, if not done.
4. **Pending transfers**: one or more _virements à faire_.

Offline on Android is never a banner (the sync status icon says it); offline on web is the app-level banner from [Offline and sync](../patterns.md#offline-and-sync), not a Home banner.

## Main flows

### Log an expense (under five seconds)

```
Home ──tap FAB──► Add ──type 42,50──► tap Courses (optional) ──tap ✓──► Home
                   │                   account switches to                 number rolls,
                   │                   Carte titres-restaurant             highlighter re-draws,
                   │                                                       Courses bar grows
                   └─ no line tapped ► saved as Hors plan (never forced)
Offline: same path; queued; snackbar « Enregistrée sur le téléphone… »
```

### A bill that waits for a tap

```
10 déc.: Électricité (automatique off) appears in « À venir ce mois-ci » as « À valider »
Home ──Valider──► sheet: 68 € pre-filled, type 71,20 ──Valider──► row leaves À venir,
                                                                hero settles (−3,20 €),
                                                                snackbar « Électricité validée : 71,20 € »
Rent, loans, subscriptions (automatique on) log themselves; highlighted once in Activité.
```

### Spend from a pot

```
Add ──Payé avec la poche Voyage──► save 180 €
   ├─ expense on Compte courant, not counted in Reste à dépenser
   └─ pending transfer Livret A → Compte courant « 180 € à reprendre »
          │
Home banner (priority 4) / Comptes « Virements à faire »
          └──C'est fait (after moving it at the bank)──► transfer recorded, « Virement noté »
```

### Overspending, calmly

```
Home: Sorties 80,00 € sur 60 € « 20 € de plus que prévu »
   └──Prendre sur une autre ligne──► Move money sheet: 20 €, from Cadeaux (105 € left, pre-selected)
          └──► month overrides: Sorties 80 €, Cadeaux 130 € (décembre only); hero unchanged
Negative hero: the same sheet offers only unsettled savings lines, which do raise the hero.
```

### Weekly check-in

```
Sunday 19:00 notification / Home banner (Sun 19:00 → end of Monday)
   └──► Check-in: week total, weekly lines ─► hors plan to tidy (tap a line chip)
        ─► next week's bills ─► optional balance check ─► Terminer ─► back
```

### Month close

```
5 déc. notification « Novembre est terminé » / Home banner (priority 2)
   └──► [0. À régler] ─► 1. Novembre en chiffres ─► 2. Reste du mois 212,40 €
        ─► choose: Mettre dans une poche (pending transfer) │ Garder pour décembre
        ─► 3. Clôturer novembre ─► « Novembre clôturé » ─► Home (décembre updated)
Negative leftover: Garder pour décembre (lowers it) │ Couvrir avec une poche
```

### First run

```
Login ─► 1. Début du mois ─► 2. Comptes et soldes ─► 3. Poches ─► 4. Groupes
      ─► 5. Lignes (margin preview) ─► 6. Déjà passé ce mois-ci (hero preview) ─► Commencer ─► Home
Each step saves; leaving resumes at the first unfinished step (« Reprendre les premiers pas »).
```

### Change one month of the plan

```
À venir ─► Mars 2027 ─► Voir le plan de mars ─► line ─► Changer pour un mois ─► amount ─► Enregistrer
Year grid (web) ─► cell ─► Changer pour ce mois seulement ─► same sheet
```

## Example data

Every wireframe uses one consistent set of figures so the screens can be checked against each other and against the formulas.

- **Today:** jeudi 10 décembre 2026. Pocket in use since juillet 2026. Start day: the 5th. Budget month _décembre_: 5 déc. → 4 janv. (31 days; 26 days left including today; 4 days left this week). _Novembre_ ended on 4 décembre and isn't closed yet.
- **Income:** Salaire 2 400 € (reçu le 5), Titres-restaurant 180 € on the meal-voucher card (reçu le 5). Both settled.
- **Bills (1 188,48 €):** Loyer 780 € (le 5, automatic), Électricité 68 € (le 10, _à valider_, confirmed later at 71,20 €), Téléphone 15,99 € (le 12, subscription), Netflix 13,49 € (le 15, subscription), Prêt auto 216 € (le 8, ends mars 2028), Prêt étudiant 95 € (le 15, ends décembre 2027). Yearly subscription _Stockage en ligne_ 29,99 € in mars; _Assurance auto_ 350 € in juillet, paid by its provision.
- **Savings (329,17 €):** Voyage 200 € (until juin 2027), Épargne générale 100 €, Provision assurance auto 29,17 € (350 ÷ 12, rounded up).
- **Spending lines:** Courses 35 € a week (155 € in décembre) on the meal-voucher card, Carburant 80 €, Sorties 60 €, Coiffeur 25 € (rollover on), Cadeaux 20 € (150 € override for décembre), Animaux 40 €.
- **Spent so far in décembre (275,70 €):** Courses 64,30 € (22,00 € this week), Sorties 80,00 € (20 € over), Carburant 50,00 €, Cadeaux 45,00 €, Animaux 12,90 €, Hors plan 23,50 € (3 expenses).
- **Home:** _Reste à dépenser_ 2 580 − 1 518,65 − 275,70 = **785,65 €**, _30,21 € par jour_, _120,86 € cette semaine_.
- **Accounts:** Compte courant 1 642,18 € (default); Livret A 4 530,00 € holding pots Voyage 1 800 € (objective 3 000 € in juin), Épargne générale 2 200 €, Provision assurance auto 145,85 €, 204,15 € unassigned and 180 € _à reprendre_; Carte titres-restaurant 96,40 €; Espèces 35,00 €. Loans: Prêt auto 3 240 € left (fin mars 2028), Prêt étudiant 1 140 € (fin décembre 2027).
- **Novembre (to close):** leftover 212,40 € after a 25 € Coiffeur carry.

The instalment (_Ordinateur_) in [plan.md](plan.md#instalment-purchase) is a creation example and isn't part of the baseline figures.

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
| `[ Label ]`             | Button. `▾` select or menu. `‹ ›` month switcher. `▌…◀` selected row (web)                                       |
| Annotations             | Right of the frame, after the border                                                                             |

Wireframes show structure and real content, not exact spacing; spacing and sizes come from [04-layout.md](../04-layout.md).

## Strings

Every string these screens use is in [09-content.md](../09-content.md#copy-library), screen-specific ones under [Screen copy](../09-content.md#screen-copy).

## Decisions

Settled by the owner in December 2026; the screen files follow them.

1. **Home banner** is a component: [Home banner](../components/pocket-components.md#home-banner), icons in 07.
2. **Due items at close:** step 0 lists them; _Continuer_ is always enabled and anything left counts as _Pas ce mois-ci_ ([month-close.md](month-close.md#step-0-before-closing-only-when-needed)).
3. **Leftover:** one choice for the whole amount in v1 (one pot, or kept for next month).
4. **Pot balance while money is owed back:** the pot shows the bank's figure with _à reprendre_ under it; the savings account shows what the bank shows.
5. **Changing the start day** takes effect from the next budget month; the current month keeps its dates ([settings.md](settings.md#start-day)).
6. **_Épargné_ in reports:** savings-line transfers plus leftovers sent to a pot at close. A leftover kept for next month doesn't count.
7. **Password recovery:** none in v1; the owner resets it on the server with a documented command.
8. **Plan offline on Android:** read-only; only operations, _Valider_ and _C'est fait_ queue.
9. **Before-Pocket day-to-day total:** one amount is enough (it counts as hors plan in the first month); _Détailler par ligne_ stays optional.
10. **Activity day totals:** spending only, bills included (expenses − refunds that day), income added as _… entrés_, transfers excluded.
