# Settings (Réglages)

**Answers:** how is Pocket set up, and how do I get my data out?

The v1 settings and nothing more ([Settings (v1)](../../spec/02-concepts.md#settings-v1)): budget month start day, default account, reminders (Android), export, log out. Theme follows the phone, so there is no theme setting (D10). Groups, lines, accounts and pots are managed where they live (Plan, Comptes), not here.

Routes: Android `/settings`, web `/settings`.

## Entry points

- Android: Home top app bar `settings` icon.
- Web: sidebar _Réglages_, pinned at the bottom.
- Notification channel settings link back into the app's _Rappels_ section (Android's _Paramètres supplémentaires dans l’application_).

## Android layout

```
┌──────────────────────────────────────────┐
│  ←  Réglages                             │ small top app bar
│                                          │
│  Budget                                  │ titleSmall section header
│  ┌──────────────────────────────────────┐│ grouped block, surfaceContainerLow
│  │ Début du mois                        ││ two-line list row
│  │ Le 5 (5 déc. → 4 janv.)              ││
│  │──────────────────────────────────────││
│  │ Compte par défaut                    ││
│  │ Compte courant                       ││
│  └──────────────────────────────────────┘│
│                                          │
│  Rappels                                 │
│  ┌──────────────────────────────────────┐│
│  │ Rappel du soir                  [●]  ││ switch
│  │ À 20:30, si rien n’est noté          ││
│  │──────────────────────────────────────││
│  │ Point de la semaine             [●]  ││
│  │ Dimanche à 19:00                     ││
│  │──────────────────────────────────────││
│  │ Clôture du mois                 [●]  ││
│  │ Le lendemain de la fin du mois       ││
│  └──────────────────────────────────────┘│
│                                          │
│  Données                                 │
│  ┌──────────────────────────────────────┐│
│  │ ⤓ Exporter en CSV                    ││
│  │──────────────────────────────────────││
│  │ ⤓ Exporter en JSON                   ││
│  └──────────────────────────────────────┘│
│                                          │
│  Compte                                  │
│  ┌──────────────────────────────────────┐│
│  │ ⇥ Se déconnecter                     ││
│  └──────────────────────────────────────┘│
│                                          │
│  Pocket 1.0.0                            │ bodySmall, pencil
│  Serveur : pocket.exemple.fr             │ (server host, read-only)
│  Synchronisé à 14:32                     │
└──────────────────────────────────────────┘
```

- Grouped settings blocks use `surfaceContainerLow` ([Surfaces](../02-color.md#surfaces-the-page-model)); rows are M3 list items with hairline dividers inside a block, with no trailing chevron ([Lists](../components/system-components.md#lists)): the value under the label says what a tap changes.
- Tapping a reminder row (outside its switch) opens its time picker; _Point de la semaine_ opens a sheet with a day select and a time picker.
- The footer shows the version, the server and the last sync, for support and trust. The server host shown is the configured one; the wireframe's is a placeholder.

### Start day

Tapping _Début du mois_ opens a sheet:

```
│  Début du mois                           │
│  ( ) Le 1er du mois                      │
│  (●) Le 5                                │
│  ( ) Un autre jour   [ 27 ▾ ]            │
│                                          │
│  Décembre ira du 5 décembre au 4 janvier.│ live preview
│  [            Enregistrer             ]  │ full-width filled button
```

On Android the sheet has one full-width filled _Enregistrer_ and no _Annuler_: drag, back and a scrim tap dismiss it ([Bottom sheets](../components/system-components.md#bottom-sheets)). On web medium+ the same form is a dialog ending with _Annuler_ and a filled _Enregistrer_ ([Dialogs](../components/system-components.md#dialogs)).

Changing the day asks once, naming the transition month: _Changer le début du mois ?_ / _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er._ / _Changer_, _Annuler_. The new day applies from the next budget month; the current month keeps its dates, so nothing on screen changes mid-month, and closed months never change ([Budget month](../../spec/02-concepts.md#budget-month)). The sheet previews the same sentence live as a day is picked.

### Default account

A select of active accounts (archived ones excluded); changing it takes effect on the next Add. Lines with their own default keep it.

### Export

_Exporter en CSV_ / _Exporter en JSON_ generate the full export (all operations, lines, accounts, pots, snapshots). Pattern: [Export](../patterns.md#export).

- Android: progress in place of the row's icon, then the system share sheet with the file (`pocket-export-2026-12-10.zip` for CSV, one file per table; `.json` for JSON). Snackbar _Export prêt_ with _Ouvrir_ if the share sheet is dismissed.
- Web: the browser download starts; snackbar _Export prêt_.

## Web layout

Reading page, 720px. At expanded width, a two-column form is allowed ([Alignment](../04-layout.md#alignment)): label and description on the left, control on the right.

```
┌────────────┬────────────────────────────────────────────────────────────┐
│ Sidebar    │  Réglages                                                  │ headlineLarge
│            │                                                            │
│            │  Budget                                                    │ titleMedium
│            │  Début du mois                       [ Le 5           ▾ ]  │
│            │  Décembre : 5 déc. → 4 janv.                               │
│            │  Compte par défaut                   [ Compte courant ▾ ]  │
│            │                                                            │
│            │  Rappels                                                   │
│            │  Les rappels se règlent dans l’appli Android.              │ bodyMedium, pencil
│            │                                                            │
│            │  Données                                                   │
│            │  Exporter toutes tes données     [Exporter en CSV]         │
│            │                                  [Exporter en JSON]        │
│            │                                                            │
│            │  Compte                                                    │
│            │  [ Se déconnecter ]                                        │
│            │                                                            │
│            │  Pocket 1.0.0, synchronisé à 14:32                         │
└────────────┴────────────────────────────────────────────────────────────┘
```

Web has no notifications in v1 ([What runs where](../../spec/04-v1-scope.md#what-runs-where)), so _Rappels_ is one sentence: no switches and no time picker on web. Medium and compact: single column, same order.

## Content hierarchy

Sections in the order they're needed: budget behavior first (rare but important), reminders (set once), data (occasional), account (rare). No section is bigger than another.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Lists](../components/system-components.md#lists), [Dividers](../components/system-components.md#dividers), [Selection controls](../components/system-components.md#selection-controls) (switches, radios), [Menus and selects](../components/system-components.md#menus-and-selects), [Date and time pickers](../components/system-components.md#date-and-time-pickers) (time picker, Android only), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Buttons](../components/system-components.md#buttons), [Progress and loading](../components/system-components.md#progress-and-loading), [Snackbars](../components/system-components.md#snackbars), [Sync status](../components/pocket-components.md#sync-status).

## States

| State                                                         | What shows                                                                                                                                                                                                                             |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Notifications not allowed** (Android 13+ permission denied) | The _Rappels_ block shows a row on top: _Les notifications sont désactivées pour Pocket._ with _Autoriser_ (opens the system permission prompt or the app's notification settings). Switches stay usable and take effect once allowed. |
| **Exact alarms not allowed**                                  | Reminders still fire, possibly a few minutes late; no message (Pocket's reminders don't need exactness).                                                                                                                               |
| **Exporting**                                                 | The row shows a `LoadingIndicator` and _Préparation de l’export…_; other rows stay usable.                                                                                                                                             |
| **Export failed**                                             | Snackbar _L’export n’a pas abouti._ with _Réessayer_.                                                                                                                                                                                  |
| **Offline (Android)**                                         | Start day and default account need the server: rows disabled with _Disponible en ligne_. Reminders work (local). Export disabled.                                                                                                      |
| **Offline (web)**                                             | App-level banner; everything disabled except _Se déconnecter_.                                                                                                                                                                         |
| **Log out with unsent operations**                            | Dialog _2 opérations ne sont pas encore envoyées_ / _Si tu te déconnectes maintenant, elles seront perdues._ / _Se déconnecter quand même_, _Annuler_ ([Confirmation dialogs](../09-content.md#confirmation-dialogs)).                 |
| **Log out, nothing pending**                                  | No dialog: logs out and opens [Login](login.md).                                                                                                                                                                                       |

## Interactions

| Target              | Gesture       | Result                                                                              |
| ------------------- | ------------- | ----------------------------------------------------------------------------------- |
| _Début du mois_     | Tap           | Start-day sheet, then the confirm dialog on save.                                   |
| _Compte par défaut_ | Tap           | Account select.                                                                     |
| Reminder switch     | Tap           | On / off (`TOGGLE_ON` / `TOGGLE_OFF`); schedules or cancels the local notification. |
| Reminder row        | Tap           | Time picker (and day select for the check-in).                                      |
| Export row          | Tap           | Starts the export.                                                                  |
| _Se déconnecter_    | Tap           | Logs out (with the dialog when operations are pending).                             |
| Back                | Tap / gesture | Home.                                                                               |

**Web keyboard:** standard form order; selects open with `Space`/`Enter`.

## Motion

Switch thumb (spatial.fast). Sheets and dialogs per the system components. Nothing else.

## Accessibility

- Headings: _Réglages_ (h1), section titles (h2).
- Rows expose their current value: _Début du mois, le 5._ / _Rappel du soir, activé, à 20 h 30, si rien n’est noté._
- Switch rows are a single target with the switch state announced (the whole row toggles).

## Copy

From [09-content.md](../09-content.md): _Réglages_, _Compte par défaut_, _Exporter en CSV_, _Exporter en JSON_, _Export prêt_, _Ouvrir_, _Réessayer_, the log-out dialog, notification channel names _Rappels_ and _Clôture du mois_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Budget_, _Début du mois_, _Le 5 (5 déc. → 4 janv.)_, _Le 1er du mois_, _Un autre jour_, _Rappels_ (as section title), _Rappel du soir_, _À 20:30, si rien n’est noté_, _Point de la semaine_ (row), _Dimanche à 19:00_, _Clôture du mois_ (row), _Le lendemain de la fin du mois_, _Données_, _Exporter toutes tes données_, _Compte_ (section), _Se déconnecter_, _Serveur : …_, _Synchronisé à 14:32_, _Décembre ira du 5 décembre au 4 janvier._, _Décembre : 5 déc. → 4 janv._, _Changer le début du mois ?_, _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er._, _Changer_, _Les rappels se règlent dans l’appli Android._, _Les notifications sont désactivées pour Pocket._, _Autoriser_, _Préparation de l’export…_, _L’export n’a pas abouti._, _Disponible en ligne_.
