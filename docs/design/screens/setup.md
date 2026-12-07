# Setup (Premiers pas)

**Answers:** what do I need to tell Pocket so that *Reste à dépenser* is right tonight?

First-run setup, about ten minutes, by hand, no history to type ([Definition of done](../../spec/04-v1-scope.md#definition-of-done-for-v1), anti-goal: *setup takes more than about 10 minutes*). Six steps, each saved as it's done, so setup can be left and resumed. Pattern: [First-run setup](../patterns.md#first-run-setup).

Routes: Android `/setup/[step]`, web `/setup/[step]`, with steps `start-day`, `accounts`, `pots`, `groups`, `lines`, `already`.

## Entry points

- After the first successful login, when no setup exists.
- Home empty state *Commencer* (before setup) or *Reprendre les premiers pas* (setup left halfway).
- Plan empty state *Reprendre les premiers pas*.
- Never again once finished: everything it creates is edited from Plan, Comptes and Réglages afterwards.

## Steps

| # | Step | Title (`headlineMedium`) | Required to continue | Creates |
|---|---|---|---|---|
| 1 | Start day | *Quand commence ton mois ?* | yes (default the 5th, one tap) | the budget-month setting |
| 2 | Accounts | *Tes comptes aujourd'hui* | at least one account | accounts with today's balance, the default account, loans |
| 3 | Pots | *Tes poches* | no (*Passer*) | pots with balance, target |
| 4 | Groups | *Tes groupes* | at least one group | groups from the starter list or custom |
| 5 | Lines | *Ton plan* | no, but the hero needs income | lines (all kinds) |
| 6 | Already happened | *Ce qui s'est déjà passé ce mois-ci* | no (*Passer*) | before-Pocket entries |

Finishing step 6 (or skipping it) shows *Commencer*, which opens Home on the current month.

## Android layout

Every step shares a frame: [Setup progress](../components/pocket-components.md#setup-progress) at the top (the current step marked with the highlighter, the screen's one highlight), the step title, one sentence of help, the step content, and the buttons at the bottom in thumb reach.

### Step 1: start day

```
┌──────────────────────────────────────────┐
│  ← ━━━━ ──── ──── ──── ──── ────   1 / 6 │ Setup progress
│                                          │
│  Quand commence ton mois ?               │ headlineMedium
│  Le jour où ta paie arrive, en général.  │ bodyMedium
│                                          │
│  ( ) Le 1er du mois                      │ radio list
│  (●) Le 5                                │
│  ( ) Un autre jour   [ 27 ▾ ]            │
│                                          │
│  Ton mois de décembre ira du             │ live preview, bodyMedium
│  5 décembre au 4 janvier.                │
│                                          │
│                          [ Continuer ]   │
└──────────────────────────────────────────┘
```

### Step 2: accounts

```
│  ← ━━━━ ━━━━ ──── ──── ──── ────   2 / 6 │
│  Tes comptes aujourd'hui                 │
│  Le solde affiché par ta banque          │
│  maintenant. Pas besoin d'historique.    │
│                                          │
│  (⊟) Compte courant        1 642,18 €  ✎ │ added rows
│      Par défaut                          │
│  (⊟) Livret A              4 530,00 €  ✎ │
│  (⊟) Carte titres-restaurant  96,40 €  ✎ │
│                                          │
│  [+ Compte courant] [+ Compte épargne]   │ add chips by type
│  [+ Titres-restaurant] [+ Espèces]       │
│  [+ Prêt]                                │
│                                          │
│  [ Passer ]              [ Continuer ]   │ Passer hidden: 1 account needed
```

- Tapping an add chip opens a short sheet: *Nom* (pre-filled with the type name), *Solde aujourd'hui* (decimal field), and for a loan *Reste à payer*, *Mensualité*, *Prélevé le*, *Jusqu'à* (the loan's bill line is created with it, in a *Prêts* group).
- The first account added becomes *Par défaut*; long-press or `✎` to change.

### Step 3: pots

```
│  Tes poches                              │
│  Une poche met de l'argent de côté pour  │
│  un projet. Elle vit dans un compte      │
│  épargne.                                │
│                                          │
│  ╭──────────────────────────────────────╮│ Pot tile, compact
│  │ ⌓ Voyage                  1 800,00 € ││
│  │   Objectif 3 000 € en juin 2027      ││
│  ╰──────────────────────────────────────╯│
│  ╭──────────────────────────────────────╮│
│  │ ⌓ Épargne générale        2 200,00 € ││
│  ╰──────────────────────────────────────╯│
│  Livret A : 4 530,00 €, dont 530 € non   │ remaining unassigned, pencil-free
│  attribués                               │
│  Créer une poche                         │
│                                          │
│  [ Passer ]              [ Continuer ]   │
```

- The pot sheet: *Nom*, *Dans le compte* (savings accounts only), *Solde aujourd'hui*, *Objectif* (optional amount and month), icon and color.
- Set-asides (*Provision*) are created from Plan later, or from step 5 for a yearly bill.
- Skipped entirely if no savings account exists (the step shows *Ajoute d'abord un compte épargne pour créer une poche.* and *Continuer*).

### Step 4: groups

```
│  Tes groupes                             │
│  Coche ceux qui te servent. Tu pourras   │
│  en ajouter d'autres.                    │
│                                          │
│  [✓] (⌂) Logement                        │ checkbox list with avatars
│  [✓] (◎) Courses                         │ in their fixed starter colors
│  [✓] (◎) Transport                       │
│  [✓] (↻) Abonnements                     │
│  [✓] (◎) Sorties                         │
│  [ ] (+) Santé                           │
│  [✓] (◎) Animaux                         │
│  [✓] (◎) Cadeaux                         │
│  [✓] (♡) Épargne                         │
│  [✓] (€) Revenus                         │
│  Nouveau groupe                          │ text button
│                                          │
│                          [ Continuer ]   │
```

- Starter groups and colors from [Group colors](../02-color.md#group-colors). Only groups: lines are always created by hand (spec).
- Tapping a group's name (not the checkbox) opens the group editor to rename it or change icon and color.

### Step 5: lines

```
│  ← ━━━━ ━━━━ ━━━━ ━━━━ ━━━━ ────   5 / 6 │
│  Ton plan                                │
│  Ce que tu prévois chaque mois : paie,   │
│  loyer, courses…                         │
│                                          │
│  Revenus                              ▾  │ group, expanded
│  (◎) Salaire     2 400 €, reçu le 5      │ pencil amount
│  (◎) Titres-restaurant  180 €, reçu le 5 │
│  Ajouter une ligne                       │
│                                          │
│  Logement                             ▾  │
│  (◎) Loyer       780 €, prélevé le 5  ↯  │
│  Ajouter une ligne                       │
│  Courses                              ▸  │ collapsed, no lines yet
│  ...                                     │
├──────────────────────────────────────────┤
│  Marge prévue en décembre     552,35 €   │ sticky footer, pencil
│  [ Passer ]              [ Continuer ]   │
└──────────────────────────────────────────┘
```

- *Ajouter une ligne* opens the **quick line form** in a sheet: *Nom*, *Genre* (pre-set from the group: *Revenus* → Revenu, *Épargne* → Épargne, otherwise Dépense courante, with Charge one tap away), *Montant*, *Fréquence* (default *Tous les mois*), *Prélevé le* / *Reçu le* / *Viré le* for dated kinds, *Plus d'options* (opens the full [line editor](plan.md#line-editor)). Saving keeps the sheet open with a fresh form (*Enregistrer et ajouter*) so several lines go in quickly; *Enregistrer* closes it.
- The sticky footer shows the plan's margin for the current month, updating as lines are added. It's the feedback that the plan adds up.
- A yearly bill offers *Mettre de côté chaque mois* right in the quick form (creates the set-aside, see [Set-aside](plan.md#set-aside-provision)).

### Step 6: already happened this month

```
│  Ce qui s'est déjà passé ce mois-ci      │
│  Tes soldes d'aujourd'hui en tiennent    │
│  déjà compte. Coche ce qui est passé     │
│  depuis le 5 décembre.                   │
│                                          │
│  Revenus et charges                      │ titleMedium
│  [✓] Salaire                 2 400 €  ✎  │ dated lines due before today,
│  [✓] Titres-restaurant         180 €  ✎  │ pre-checked, amount editable
│  [✓] Loyer                     780 €  ✎  │
│  [✓] Prêt auto                 216 €  ✎  │
│  [✓] Épargne Voyage            200 €  ✎  │
│  [ ] Électricité                68 €  ✎  │ due later this month: unchecked
│                                          │
│  Déjà dépensé au quotidien               │
│  ┌──────────────────────┐                │
│  │ 275,70 €             │                │ one total
│  └──────────────────────┘                │
│  Détailler par ligne                  ▸  │ optional per-line fields
│                                          │
│  Reste à dépenser aujourd'hui            │ preview, amount.title, ink
│  785,65 €                                │
│                                          │
│  [ Passer ]              [ Commencer ]   │
```

- Lines whose due day is before today are listed pre-checked; lines due later aren't listed (they'll happen normally). Each checked line becomes a before-Pocket entry at the planned amount, editable ([First month after setup](../../spec/02-concepts.md#first-month-after-setup)).
- The day-to-day total is one field; *Détailler par ligne* reveals one field per spending line so line progress is right too. Without detail, the total counts as hors plan for the month (*Avant Pocket*).
- The preview shows *Reste à dépenser* as it will be on Home, so the owner can sanity-check it against the bank before finishing.
- Skipped automatically when setup happens on the first day of the budget month.

## Web layout

Reading page, 720px, same steps and frame. At expanded width the setup progress becomes a vertical list of step names on the left of the page (all six visible, done ones with a check, the current one highlighted), and the content sits to its right; the buttons sit at the bottom of the content, not sticky.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  pocket                                                                  │ no sidebar during setup
│                                                                          │
│   ✓ Début du mois          Ton plan                                      │
│   ✓ Comptes                Ce que tu prévois chaque mois : paie, loyer,  │
│   ✓ Poches                 courses…                                      │
│   ✓ Groupes                                                              │
│   ░ Lignes ░               Revenus                                       │
│     Déjà passé             Salaire            2 400 €   reçu le 5        │
│                            Titres-restaurant    180 €   reçu le 5        │
│                            Ajouter une ligne                             │
│                            ...                                           │
│                            Marge prévue en décembre : 552,35 €           │
│                                              Passer   [ Continuer ]      │
└──────────────────────────────────────────────────────────────────────────┘
```

No sidebar during setup on web; navigation bar hidden on Android. A `close` icon (Android) or *Terminer plus tard* link (web) leaves setup and lands on Home's *Reprendre les premiers pas* state.

## Content hierarchy

One step, one question, one title. The live preview at the bottom of steps 1, 5 and 6 (month range, margin, *Reste à dépenser*) is the reward: each step shows its effect.

## Components

[Setup progress](../components/pocket-components.md#setup-progress), [Selection controls](../components/system-components.md#selection-controls), [Chips](../components/system-components.md#chips), [Text fields](../components/system-components.md#text-fields), [Menus and selects](../components/system-components.md#menus-and-selects), [Bottom sheets](../components/system-components.md#bottom-sheets), [Account row](../components/pocket-components.md#account-row), [Pot tile](../components/pocket-components.md#pot-tile), [Line row](../components/pocket-components.md#line-row), [Group header](../components/pocket-components.md#group-header), [Avatars](../components/pocket-components.md#avatars), [Summary figures](../components/pocket-components.md#summary-figures), [Buttons](../components/system-components.md#buttons).

## Data

- Budget month from the start day ([Budget month](../../spec/02-concepts.md#budget-month), including the day 29–31 rule: picking 31 previews *En février, ton mois commencera le 28.*).
- Account balance = the typed balance as the starting balance, dated today.
- Savings account: Σ pots ≤ account balance; the rest is *non attribué*. A pot total above the account's balance is an error: *Les poches dépassent le solde du Livret A de 120 €.*
- Margin preview: [Coming months](../../spec/02-concepts.md#coming-months) formula for the current month.
- Before-Pocket entries count in the budget but change no balance ([First month after setup](../../spec/02-concepts.md#first-month-after-setup)).
- Example (setup done on 10 décembre): income 2 580 (both checked) − committed 1 518,65 (loyer, prêt auto and Épargne Voyage checked as already happened, the rest still planned) − before-Pocket day-to-day 275,70 = 785,65 €, the same figure Home shows.

## States

| State | What shows |
|---|---|
| **Resume** | Opens at the first unfinished step; done steps show a check in the progress and can be revisited. |
| **No income line at step 5** | *Continuer* still works, with a note: *Sans revenu prévu, le reste à dépenser sera négatif.* |
| **Validation** | Inline errors from [Forms and validation](../patterns.md#forms-and-validation): *Donne un nom à cette ligne*, *Indique un montant*. |
| **First day of the month** | Step 6 is skipped; progress shows five steps. |
| **Offline (Android)** | Setup needs the server: *Pas de connexion. Les premiers pas se font en ligne.* with *Réessayer*. Typed values are kept. |
| **Server error** | Snackbar *Le serveur ne répond pas. Réessaie dans un moment.*; the step keeps its values. |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| *Continuer* | Tap | Saves the step, next step (shared axis X). `REJECT` with the field error if the step's requirement isn't met. |
| *Passer* | Tap | Next step without saving anything for this one. |
| Back arrow / gesture | | Previous step; values already saved stay. |
| Progress step (web, done ones) | Click | Jumps to that step. |
| *Commencer* | Tap | Finishes setup, `CONFIRM`, Home (container fade). |
| Added row `✎` | Tap | Its sheet, pre-filled; *Supprimer* inside the sheet. |

**Web keyboard:** standard form order; `Enter` in the last field of a sheet saves it.

## Motion

Steps slide (shared axis X). The highlighter in the progress moves to the next step (spatial.default). On *Commencer*, Home appears and the hero draws its highlighter swipe for the first time ([The signature moment](../06-motion-haptics.md#the-signature-moment-the-number-settles), step 3 only).

## Accessibility

- Each step's title is the h1 and the pane title on Android; *Étape 5 sur 6* is announced with it.
- Progress is a list with *fait* / *en cours* / *à venir* states in the labels, not only the highlight.
- The live previews are polite live regions.
- Checkbox rows in step 6: *Salaire, 2 400 euros prévus, déjà reçu, coché. Modifier le montant.*

## Copy

From [09-content.md](../09-content.md): *Premiers pas*, *Continuer*, *Passer*, *Commencer*, *Ce qui s'est déjà passé ce mois-ci*, *Avant Pocket*, *Compte courant*, *Compte épargne*, *Carte titres-restaurant*, *Espèces*, *Prêt*, *Compte par défaut*, *Solde affiché par ta banque*, *Poche*, *Objectif*, *Pas encore de poche*, *Une poche met de l'argent de côté pour un projet.*, *Créer une poche*, *Ajouter une ligne*, *Marge prévue*, *Reste à dépenser*, *Donne un nom à cette ligne*, *Indique un montant*.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Quand commence ton mois ?*, *Le jour où ta paie arrive, en général.*, *Le 1er du mois*, *Le 5*, *Un autre jour*, *Ton mois de décembre ira du 5 décembre au 4 janvier.*, *En février, ton mois commencera le 28.*, *Tes comptes aujourd'hui*, *Le solde affiché par ta banque maintenant. Pas besoin d'historique.*, *Solde aujourd'hui*, *Mensualité*, *Tes poches*, *Elle vit dans un compte épargne.*, *Dans le compte*, *Livret A : 4 530,00 €, dont 530 € non attribués*, *Ajoute d'abord un compte épargne pour créer une poche.*, *Les poches dépassent le solde du Livret A de 120 €.*, *Tes groupes*, *Coche ceux qui te servent. Tu pourras en ajouter d'autres.*, *Ton plan*, *Ce que tu prévois chaque mois : paie, loyer, courses…*, *Enregistrer et ajouter*, *Marge prévue en décembre*, *Coche ce qui est passé depuis le 5 décembre.*, *Tes soldes d'aujourd'hui en tiennent déjà compte.*, *Revenus et charges*, *Déjà dépensé au quotidien*, *Détailler par ligne*, *Reste à dépenser aujourd'hui*, *Sans revenu prévu, le reste à dépenser sera négatif.*, *Pas de connexion. Les premiers pas se font en ligne.*, *Terminer plus tard*, *Début du mois*, *Déjà passé*, starter group names *Santé* etc. (already in 02-color).
