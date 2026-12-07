# Plan

**Answers:** what do I expect to earn, pay, save and spend, month after month?

The plan is everything in pencil: groups and their lines, each line's schedule, month overrides, instalment purchases and set-asides. On Android it's a simple form for occasional changes; on the web it's the main place to plan ([What runs where](../../spec/04-v1-scope.md#what-runs-where)).

The plan for any month is computed from the lines, never copied ([Plan](../../spec/02-concepts.md#plan)). The screen therefore always shows lines, with their amounts **for a chosen month**, so overrides and weekly-to-monthly conversions are visible where they apply.

Routes:

| Screen | Android | Web |
|---|---|---|
| Plan, lines | `/(tabs)/plan` (segment *Lignes*) | `/plan` |
| Coming months | `/(tabs)/plan?view=ahead` (segment *À venir*, see [ahead.md](ahead.md)) | `/ahead` (own sidebar item) |
| Line editor | `/plan/line/[id]`, `/plan/line/new?group=<id>&kind=bill` | `/plan/lines/[id]` (detail pane) |
| Group editor | `/plan/group/[id]` (sheet) | dialog over `/plan` |
| Instalment purchase | `/plan/instalment/new` | dialog over `/plan` |
| Set-aside | `/plan/set-aside/new` | dialog over `/plan` |
| Archived lines | `/plan/archived` | `/plan?archived=1` |

## Entry points

- Navigation bar *Plan* (Android), sidebar *Plan* (web).
- Home upcoming row → line editor. Activity line header *Modifier la ligne* → line editor.
- *Changer pour ce mois seulement* from Activity or Home → line editor scrolled to overrides, month pre-filled.
- Ahead month row → Plan for that month. Year grid cell → line editor for that line and month.
- Subscriptions row → line editor.
- Setup's lines step reuses the line editor in a compact form ([setup.md](setup.md)).
- Empty-state *Ajouter une ligne* anywhere.

## Android layout: lines

```
┌──────────────────────────────────────────┐
│  Plan                          ↻    ⋮    │ top app bar; autorenew = Abonnements
│                                          │
│  ┌──────────────────┬─────────────────┐  │ segmented buttons
│  │ ✓ Lignes         │ À venir         │  │
│  └──────────────────┴─────────────────┘  │
│                                          │
│  ‹   Décembre  ▾   ›                     │ month switcher: amounts for this month
│                                          │
│  Revenus prévus             2 580 €      │ Summary figures, all pencil
│  Sorties prévues            2 027,65 €   │ bills + savings + spending
│  Marge prévue                 552,35 €   │ titleMedium weight
│                                          │
│  ⌂ Logement                  848 €    ▾  │ Group header: icon, name, total
│    (◎) Loyer                    780 €    │ line row, pencil amount
│        Tous les mois, prélevé le 5  ↯    │ schedule summary
│    (◎) Électricité               68 €    │
│        Tous les mois, prélevé le 10 ◷    │ schedule = à valider
│                                          │
│  ⊕ Courses                    155 €   ▾  │
│    (◎) Courses                  155 €    │
│        35 € chaque semaine  ▥            │ view_week icon
│                                          │
│  ⌘ Cadeaux                     150 €  ▾  │
│    (◎) Cadeaux                  150 €    │ override this month:
│        Tous les mois, 20 € d'habitude ✎  │ edit_calendar marker
│                                          │
│  ◎ Transport                   296 €  ▾  │
│    (◎) Prêt auto                216 €    │
│        Prélevé le 8, jusqu'à mars 2028 ↯ │
│    (◎) Carburant                 80 €    │
│    ...                                   │
│                                          │
│  ↻ Abonnements               29,48 €  ▸  │ collapsed group
│  ♡ Épargne                   329,17 €  ▸  │
│  € Revenus                  2 580 €   ▸  │
│                                          │
│                        ┌──────────────┐  │
│                        │ +  Ajouter   │  │ extended FAB → menu
│                        └──────────────┘  │
├──────────────────────────────────────────┤
│  ⌂ Accueil  ▤ Activité  ✎ Plan  ▣ Comptes│
└──────────────────────────────────────────┘
```

Notes:

- The Cadeaux example shows a month override (20 € a month usually, 150 € for décembre). The row shows the override amount and *20 € d'habitude*, with the `edit_calendar` marker.
- Groups are ordered by the owner (drag in the group's overflow *Déplacer*, or on web by drag handle). Within a group, lines are ordered income, bills, savings, spending, then by due day, then name. The plan's order is the order of Home's spending lines.
- Group header total = Σ planned amounts of its lines this month; income lines count positive, everything else positive too (the header shows what the group plans, not a margin).
- Groups expand and collapse; the state is remembered per device. All expanded by default the first time.
- On Android the Plan tab has its own extended FAB *Ajouter* (not *Dépense*): it opens a menu: *Nouvelle ligne*, *Paiement en plusieurs fois*, *Provision*, *Nouveau groupe*. The brief's Dépense FAB lives on Home and Activity only.
- Overflow `⋮`: *Lignes archivées*, *Réorganiser les groupes*; on compact web also *Rapports* (the only way to reach Reports at that width, since the bottom bar has four items).
- Top app bar `autorenew` icon opens [Subscriptions](subscriptions.md) (content description *Abonnements*).

## Line editor

A full screen on Android (pushed), the detail pane on web. The form adapts to the kind. Pattern: [Forms and validation](../patterns.md#forms-and-validation).

```
┌──────────────────────────────────────────┐
│  ✕  Loyer                   [Enregistrer]│ top app bar: close, title, save
│                                          │
│  780 € tous les mois, prélevé le 5,      │ Schedule summary, live, pencil
│  automatique, depuis janvier 2026        │
│                                          │
│  Nom                                     │
│  ┌────────────────────────────────────┐  │
│  │ Loyer                              │  │ filled text field
│  └────────────────────────────────────┘  │
│  Genre                                   │
│  ┌────────────────────────────────────┐  │
│  │ ⎘ Charge                        ▾ │  │ select: Revenu, Charge,
│  └────────────────────────────────────┘  │ Dépense courante, Épargne
│  Groupe                                  │
│  ┌────────────────────────────────────┐  │
│  │ ⌂ Logement                      ▾ │  │
│  └────────────────────────────────────┘  │
│                                          │
│  Montant                                 │
│  ┌──────────────┐                        │
│  │ 780,00     € │                        │ decimal keyboard
│  └──────────────┘                        │
│  Fréquence                               │
│  ┌────────────────────────────────────┐  │
│  │ Tous les mois                   ▾ │  │
│  └────────────────────────────────────┘  │
│  Prélevé le                              │
│  ┌──────┐                                │
│  │  5   │  du mois                       │ day 1 to 31
│  └──────┘                                │
│  À partir de          Jusqu'à            │
│  [Janvier 2026 ▾]     [Sans fin ▾]       │ month pickers
│                                          │
│  Automatique                      [●]    │ switch
│  Enregistré tout seul le jour prévu.     │ helper
│  Abonnement                       [ ]    │ bills only
│  Compte par défaut                       │
│  [Compte courant                    ▾]   │
│  Payé avec une poche              [ ]    │ bills only (set-asides)
│                                          │
│  Montants différents                     │ section, titleMedium
│  Juillet 2027               820 €    ✕   │ override rows
│  Changer pour un mois                    │ text button
│                                          │
│  Archiver la ligne                       │ text button
│  Supprimer la ligne                      │ text button, error color text
└──────────────────────────────────────────┘
```

### Fields by kind

| Field | Revenu | Charge | Dépense courante | Épargne | Notes |
|---|---|---|---|---|---|
| Nom | yes | yes | yes | yes | Required: *Donne un nom à cette ligne* |
| Genre | yes | yes | yes | yes | Changing kind keeps compatible fields, clears the rest after a confirm |
| Groupe | yes | yes | yes | yes | Defaults to the group the editor was opened from |
| Montant | yes | yes | yes, per week if weekly | yes | Integer cents; planned amounts display without zero cents |
| Fréquence | all but weekly | all but weekly | all, incl. *Chaque semaine* | all but weekly | *Tous les mois*, *Chaque semaine*, *Tous les 2 mois*, *Tous les 3 mois*, *Tous les 6 mois*, *Tous les ans*, *Une seule fois* |
| Mois (for every N months, yearly) | yes | yes | yes | yes | *Premier mois* for every N months; *Mois* for yearly (*Juillet*) |
| Mois (once) | yes | yes | yes | yes | *Mois* picker, replaces start/end |
| Day | *Reçu le* | *Prélevé le* | no | *Viré le* | 1 to 31; *Choisis un jour entre 1 et 31*. Days past a month's end fall on its last day ([Budget month](../../spec/02-concepts.md#budget-month)) |
| À partir de / Jusqu'à | yes | yes | yes | yes | Months; *Jusqu'à* defaults to *Sans fin*; *La fin doit être après le début* |
| Automatique | default off | default on | no | default off | Helper *Enregistré tout seul le jour prévu.* |
| Abonnement | no | yes | no | no | Lists the line in Subscriptions |
| Report | no | no | yes, default off | no | *Reporter le reste au mois suivant* ([Rollover](../../spec/02-concepts.md#rollover)) |
| Compte par défaut | yes | yes | yes | yes (the *from* account) | Defaults to the global default |
| Vers la poche | no | no | no | yes, required | Which pot the transfer feeds |
| Payé avec une poche | no | yes | no | no | Bill paid from a set-aside pot |

The [Schedule summary](../components/pocket-components.md#schedule-summary) at the top restates the schedule in one sentence and updates as fields change: *35 € chaque semaine, soit 155 € en décembre* (weekly: shows the month conversion for the month selected in Plan), *350 € tous les ans en juillet, payé par la provision*, *2 400 € tous les mois, reçu le 5*.

### Month overrides

*Montants différents* lists every override (future and past open months), oldest first. *Changer pour un mois* opens a small sheet: month picker (defaults to the month selected in Plan), amount field showing the usual amount in pencil as a placeholder, *Enregistrer*. For weekly lines the override is a weekly amount (*40 € par semaine en décembre*), as the spec says. Overrides on closed months are read-only and shown with *Clôturé*.

From anywhere else (Home, Activity, year grid) the action is labelled *Changer pour ce mois seulement* and opens the same sheet with the month fixed.

### Archive and delete

- *Archiver la ligne*: no dialog; the line leaves future months, snackbar *Ligne archivée* with *Annuler*. Archived lines are listed under *Lignes archivées*, each with *Désarchiver*.
- *Supprimer la ligne*: if it has operations, the dialog from [Confirmation dialogs](../09-content.md#confirmation-dialogs): *Supprimer « Courses » ?*, *Ses 46 opérations passeront hors plan. Pour garder l'historique, archive-la plutôt.*, buttons *Archiver*, *Supprimer*, *Annuler*. With no operations: deleted directly with undo. See [Confirmations and destructive actions](../patterns.md#confirmations-and-destructive-actions).

## Group editor

A bottom sheet on Android, a dialog on web.

```
│  Groupe                                  │ headlineSmall
│  Nom                                     │
│  [ Logement                          ]   │
│  Icône                                   │
│  [home] [bolt] [water_drop] [wifi] ...   │ curated group icons from
│  (grid grouped by theme, 48dp cells)     │ 07-iconography, by theme
│  Couleur                                 │
│  (●Ardoise) (Bleuet) (Lagon) (Menthe)    │ 10 named colour swatches with
│  (Olive) (Mimosa) (Abricot) (Cacao)      │ names as labels, selected
│  (Pivoine) (Lilas)                       │ has a check
│                                          │
│  Archiver le groupe        [Enregistrer] │
```

- Preview avatar at the top updates live.
- A new group gets the next unused color ([Group colors](../02-color.md#group-colors)).
- Archiving a group with active lines asks: *Archiver « Sorties » et ses 2 lignes ?* A group can be deleted only when it has no lines.

## Instalment purchase

*Paiement en plusieurs fois*, from the *Ajouter* menu. A dialog on web, a full screen on Android.

```
│  Paiement en plusieurs fois              │
│  Nom             [ Ordinateur        ]   │
│  Montant total   [ 899,99 €          ]   │
│  ( Nombre de mois ) ( Chaque paiement )  │ segmented
│  Nombre de mois  [ 4 ]                   │
│  Premier paiement [ Janvier 2027 ▾ ]     │
│  Prélevé le      [ 15 ]                  │
│  Groupe          [ Tech ▾ ]              │
│  Compte          [ Compte courant ▾ ]    │
│                                          │
│  4 paiements : 3 de 225 € puis 224,99 €, │ preview, pencil
│  de janvier à avril 2027                 │
│                          [Enregistrer]   │
```

- *Chaque paiement* mode lists one amount field per month, for uneven schedules; the total updates from them.
- Creates a bill line with start and end months and overrides for an uneven last payment ([Instalment purchase](../../spec/02-concepts.md#instalment-purchase)), automatic on.
- In the plan list the line shows the [Instalment progress](../components/pocket-components.md#instalment-progress): *Ordinateur : 2 paiements sur 4*, *Payé 450 €, reste 449,99 €*, with `splitscreen` meta.

## Set-aside (provision)

*Provision*, from the *Ajouter* menu or from a yearly bill's editor (*Mettre de côté chaque mois*).

```
│  Provision                               │
│  Pour quelle charge ?  [ Assurance auto ]│
│  Montant               [ 350 €         ] │
│  Fréquence             [ Tous les ans ▾] │
│  Mois                  [ Juillet ▾     ] │
│  Poche                 [ Nouvelle poche dans Livret A ▾ ]
│                                          │
│  À mettre de côté      29,17 € par mois  │ proposed: 350 ÷ 12, editable
│  depuis                [ Janvier 2027 ▾ ]│
│                                          │
│  Pocket crée :                           │ summary, bodyMedium
│  la charge Assurance auto, 350 € en      │
│  juillet, payée par la poche ;           │
│  la ligne d'épargne Provision assurance  │
│  auto, 29,17 € par mois ;                │
│  la poche Provision assurance auto.      │
│                          [Créer]         │
```

- The proposed amount is the bill amount ÷ months between occurrences (12 for yearly, 3 for quarterly), rounded up to the cent so the pot is never short ([Set-aside](../../spec/02-concepts.md#set-aside-sinking-fund)). If the first bill comes sooner than a full cycle, Pocket shows the catch-up figure instead: *Pour être prêt en juillet : 50 € par mois pendant 7 mois* and lets the owner pick.
- In the plan, the bill and its savings line sit in their own groups; both show a `savings` meta linking them.

## Web layout

Expanded: list-detail. Plan is the web's main planning place, so the list is denser and the detail is always an editor.

```
┌────────────┬────────────────────────────────────────────┬────────────────────────────────────┐
│ Sidebar    │ Plan                     ‹ Décembre ›  [+ Ajouter ▾]                            │
│            │ Revenus prévus 2 580 €   Sorties prévues 2 027,65 €   Marge prévue 552,35 €    │
│            │                                            │                                    │
│            │ ⌂ Logement                         848 €   │  Loyer                     ⋮       │
│            │   Loyer       Prélevé le 5  ↯      780 €   │  780 € tous les mois, prélevé le 5,│
│            │ ▌ Électricité Prélevé le 10 ◷        68 € ◀ │  automatique, depuis janvier 2026  │
│            │ ⊕ Courses                          155 €   │                                    │
│            │   Courses     35 € chaque semaine   155 €   │  Nom          [Loyer           ]   │
│            │ ⌘ Cadeaux                          150 €   │  Genre        [Charge         ▾]   │
│            │   Cadeaux     20 € d'habitude ✎     150 €   │  Groupe       [Logement       ▾]   │
│            │ ◎ Transport                        296 €   │  Montant      [780,00 €]           │
│            │   Prêt auto   Prélevé le 8, → 03/2028 216 € │  Fréquence    [Tous les mois  ▾]   │
│            │   Carburant                          80 €   │  Prélevé le   [5]                  │
│            │   ...                                      │  ...                                │
│            │                                            │  Montants différents               │
│            │                                            │  Juillet 2027   820 €   ✕          │
│            │                                            │        Annuler   [Enregistrer]     │
└────────────┴────────────────────────────────────────────┴────────────────────────────────────┘
```

- List pane 480px; each line is one 40px row (name, schedule summary, amount). Group headers are sticky.
- The detail pane editor uses a two-column field layout at ≥ 1200px (label left, field right), single column otherwise.
- *+ Ajouter* is a split button: main action *Nouvelle ligne* (in the selected group), menu *Paiement en plusieurs fois*, *Provision*, *Nouveau groupe*.
- Drag handles appear on hover to reorder groups and lines.
- Medium and compact: list only; selecting a line opens the editor as a page.
- No *Lignes | À venir* segmented button on web: *À venir* is its own sidebar item.

## Content hierarchy

1. The three summary figures for the chosen month (pencil, `amount.title`): the plan's bottom line.
2. Groups as the primary structure, each with its total.
3. Lines with their amount for the month and their schedule in one sentence.

Everything on Plan is pencil: amounts slanted and `onSurfaceVariant`, avatars normal. Real figures don't appear here; the year grid and Activity hold them.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Segmented buttons](../components/system-components.md#segmented-buttons), [Month switcher](../components/pocket-components.md#month-switcher), [Summary figures](../components/pocket-components.md#summary-figures), [Group header](../components/pocket-components.md#group-header), [Line row](../components/pocket-components.md#line-row), [Schedule summary](../components/pocket-components.md#schedule-summary), [Instalment progress](../components/pocket-components.md#instalment-progress), [Avatars](../components/pocket-components.md#avatars), [FAB](../components/system-components.md#fab), [Menus and selects](../components/system-components.md#menus-and-selects), [Text fields](../components/system-components.md#text-fields), [Selection controls](../components/system-components.md#selection-controls), [Date and time pickers](../components/system-components.md#date-and-time-pickers) (month picker), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Snackbars](../components/system-components.md#snackbars), [Empty state](../components/pocket-components.md#empty-state).

## Data

| Figure | Formula |
|---|---|
| Line amount for the month | schedule amount for that month after overrides ([Plan](../../spec/02-concepts.md#plan)); weekly: weekly amount × days in the budget month ÷ 7 ([Weekly lines](../../spec/02-concepts.md#weekly-lines)); rollover lines add last month's carry |
| *Revenus prévus* | Σ income lines planned for the month |
| *Sorties prévues* | Σ bills planned (except bills paid from a pot) + Σ savings planned + Σ spending planned |
| *Marge prévue* | *Revenus prévus* − *Sorties prévues*, same as [Coming months](../../spec/02-concepts.md#coming-months) |
| Example, décembre | 2 580 − (1 188,48 + 329,17 + 510) = 552,35 € |

For the current month these are plan figures, not *Reste à dépenser*: Plan never shows real amounts.

## States

| State | What shows |
|---|---|
| **Loading** | Summary figures as blocks; two skeleton groups. |
| **No groups or lines** | Empty state: `edit_note`, *Ton plan est vide*, button *Ajouter une ligne*; text button *Reprendre les premiers pas* if setup wasn't finished. |
| **Group with no lines** | Under its header: *Aucune ligne dans ce groupe*, text button *Ajouter une ligne*. |
| **Closed month selected** | Lines show the snapshot's planned amounts; editing a line still edits future months, so the editor opens with a note *Novembre est clôturé : ses montants ne changeront pas.* |
| **Future month** | Normal; lines not yet started or already ended that month are hidden, with a footer *2 lignes ne commencent qu'en mars* (text button reveals them). |
| **Negative margin** | *Marge prévue −48 €* in pencil with the real minus sign; a sentence under the figures: *Le plan dépasse les revenus prévus de 48 €.* No color. |
| **Validation errors** | Inline under fields; save key `REJECT`; first invalid field focused. |
| **Offline (Android)** | Plan is readable; editing is disabled with the snackbar *Pas de connexion. Le plan se modifie en ligne.* (only operations are queued offline). |
| **Offline (web)** | App-level banner; editors disabled. |
| **Unsaved changes on leave** | *Abandonner les modifications ?* ([Leaving unsaved changes](../patterns.md#leaving-unsaved-changes)). |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| Segmented *Lignes / À venir* (Android) | Tap | Switches the tab content (shared axis X, `SEGMENT_TICK`). |
| Month switcher | Tap | Shows amounts for another month. Range: first month to 12 months ahead. |
| Group header | Tap | Expand / collapse. |
| Group header overflow | Tap | *Modifier le groupe*, *Ajouter une ligne*, *Déplacer*, *Archiver le groupe*. |
| Line row | Tap | Line editor. |
| Line row | Long-press (Android) | Starts drag to reorder within its group (with *Déplacer* accessibility actions as the alternative). |
| FAB *Ajouter* | Tap | Menu: *Nouvelle ligne*, *Paiement en plusieurs fois*, *Provision*, *Nouveau groupe*. |
| Subscriptions icon | Tap | [subscriptions.md](subscriptions.md). |
| Editor save | Tap | Saves, `CONFIRM`, back to the list, the edited row flashes its state layer once. No snackbar (the change is visible). |

**Web keyboard:** list rows are a roving-focus list (`↑`/`↓`, `Enter` opens in the detail). Group headers toggle with `Enter`/`Space`. In the editor, `Enter` in a single-line field saves; `Escape` cancels (asking once if dirty).

## Motion

Group expand/collapse: height spring and chevron rotation ([Smaller moments](../06-motion-haptics.md#smaller-moments)). *Lignes ↔ À venir*: shared axis X. Month switch: shared axis X. Editor push: native stack. Reorder: the dragged row lifts to level 2 shadow and other rows make room (spatial.default).

## Accessibility

- Headings: *Plan* (h1), summary region labelled *Plan de décembre*, group names as h2.
- Group header label: *Logement, 848 euros prévus, 2 lignes, développé*.
- Line row label: *Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique.* Override: *Cadeaux, 150 euros prévus en décembre, 20 euros d'habitude.*
- Every planned figure is announced with *prévu(s)*.
- Reordering has *Monter* / *Descendre* accessibility actions.
- The schedule summary is a polite live region in the editor.
- Color swatches have their French names as labels (*Ardoise, sélectionnée*).

## Copy

From [09-content.md](../09-content.md): *Plan*, *Ligne*, *Groupe*, *Revenu*, *Charge*, *Dépense courante*, *Épargne*, *Revenus*, *Charges*, *Dépenses courantes*, *Fréquence* and its options, *Prélevé le*, *Reçu le*, *À partir de*, *Jusqu'à*, *Montant différent pour [mois]*, *Changer pour ce mois seulement*, *Automatique*, *Enregistré tout seul le jour prévu.*, *Abonnement*, *Report*, *Reporter le reste au mois suivant*, *Archivée*, *Archiver*, *Désarchiver*, *Paiement en plusieurs fois*, *Ordinateur : 2 paiements sur 4*, *Provision*, *Compte par défaut*, *Marge prévue*, *Donne un nom à cette ligne*, *Choisis un jour entre 1 et 31*, *La fin doit être après le début*, *Aucune ligne dans ce groupe*, *Ajouter une ligne*, *Ligne archivée*, *Supprimer « Courses » ?* dialog.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Lignes*, *Revenus prévus*, *Sorties prévues*, *20 € d'habitude*, *Ajouter*, *Nouvelle ligne*, *Nouveau groupe*, *Lignes archivées*, *Réorganiser les groupes*, *Nom*, *Genre*, *Montant*, *du mois*, *Sans fin*, *Viré le*, *Vers la poche*, *Payé avec une poche*, *Premier mois*, *Mois*, *Montants différents*, *Changer pour un mois*, *40 € par semaine en décembre*, *Archiver la ligne*, *Supprimer la ligne*, *35 € chaque semaine, soit 155 € en décembre*, *350 € tous les ans en juillet, payé par la provision*, *Icône*, *Couleur*, *Archiver le groupe*, *Modifier le groupe*, *Déplacer*, *Archiver « Sorties » et ses 2 lignes ?*, *Montant total*, *Nombre de mois*, *Chaque paiement*, *Premier paiement*, *4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027*, *Payé 450 €, reste 449,99 €*, *Pour quelle charge ?*, *Poche*, *Nouvelle poche dans Livret A*, *À mettre de côté*, *29,17 € par mois*, *depuis*, *Pocket crée :*, *Créer*, *Mettre de côté chaque mois*, *Pour être prêt en juillet : 50 € par mois pendant 7 mois*, *Ton plan est vide*, *Novembre est clôturé : ses montants ne changeront pas.*, *2 lignes ne commencent qu'en mars*, *Le plan dépasse les revenus prévus de 48 €.*, *Pas de connexion. Le plan se modifie en ligne.*, *Plan de décembre*, *Monter*, *Descendre*.
