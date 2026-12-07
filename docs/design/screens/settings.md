# Settings (Réglages)

**Answers:** how is Pocket set up, and how do I get my data out?

The v1 settings and nothing more ([Settings (v1)](../../spec/02-concepts.md#settings-v1)): budget month start day, default account, reminders (Android), export, log out. Theme follows the phone, so there is no theme setting (D10). Groups, lines, accounts and pots are managed where they live (Plan, Comptes), not here.

Routes: Android `/settings`, web `/settings`.

## Entry points

- Android: Home top app bar `settings` icon.
- Web: sidebar *Réglages*, pinned at the bottom.
- Notification channel settings link back into the app's *Rappels* section (Android's *Paramètres supplémentaires dans l'application*).

## Android layout

```
┌──────────────────────────────────────────┐
│  ←  Réglages                             │ small top app bar
│                                          │
│  Budget                                  │ titleSmall section header
│  ┌──────────────────────────────────────┐│ grouped block, surfaceContainerLow
│  │ Début du mois                        ││ two-line list row
│  │ Le 5 (5 déc. → 4 janv.)            › ││
│  │──────────────────────────────────────││
│  │ Compte par défaut                    ││
│  │ Compte courant                     › ││
│  └──────────────────────────────────────┘│
│                                          │
│  Rappels                                 │
│  ┌──────────────────────────────────────┐│
│  │ Rappel du soir                  [●]  ││ switch
│  │ À 20:30, si rien n'est noté          ││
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

- Grouped settings blocks use `surfaceContainerLow` ([Surfaces](../02-color.md#surfaces-the-page-model)); rows are M3 list items with hairline dividers inside a block.
- Tapping a reminder row (outside its switch) opens its time picker; *Point de la semaine* opens a sheet with a day select and a time picker.
- The footer shows the version, the server and the last sync, for support and trust. The server host shown is the configured one; the wireframe's is a placeholder.

### Start day

Tapping *Début du mois* opens a sheet:

```
│  Début du mois                           │
│  ( ) Le 1er du mois                      │
│  (●) Le 5                                │
│  ( ) Un autre jour   [ 27 ▾ ]            │
│                                          │
│  Décembre ira du 5 décembre au 4 janvier.│ live preview
│                    Annuler [Enregistrer] │
```

Changing the day asks once, naming the transition month: *Changer le début du mois ?* / *Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.* / *Changer*, *Annuler* The new day applies from the next budget month; the current month keeps its dates, so nothing on screen changes mid-month, and closed months never change ([Budget month](../../spec/02-concepts.md#budget-month)). The sheet previews the same sentence live as a day is picked.

### Default account

A select of active accounts (archived ones excluded); changing it takes effect on the next Add. Lines with their own default keep it.

### Export

*Exporter en CSV* / *Exporter en JSON* generate the full export (all operations, lines, accounts, pots, snapshots). Pattern: [Export](../patterns.md#export).

- Android: progress in place of the row's icon, then the system share sheet with the file (`pocket-export-2026-12-10.zip` for CSV, one file per table; `.json` for JSON). Snackbar *Export prêt* with *Ouvrir* if the share sheet is dismissed.
- Web: the browser download starts; snackbar *Export prêt*.

## Web layout

Reading page, 720px. At expanded width, a two-column form is allowed ([Alignment](../04-layout.md#alignment)): label and description on the left, control on the right.

```
┌────────────┬────────────────────────────────────────────────────────────┐
│ Sidebar    │  Réglages                                                  │ headlineLarge
│            │                                                            │
│            │  Budget                                                    │ titleMedium
│            │  Début du mois                       [ Le 5           ▾ ]  │
│            │  Décembre va du 5 déc. au 4 janv.                          │
│            │  Compte par défaut                   [ Compte courant ▾ ]  │
│            │                                                            │
│            │  Rappels                                                   │
│            │  Les rappels se règlent dans l'appli Android.              │ bodyMedium, pencil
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

Web has no notifications in v1 ([What runs where](../../spec/04-v1-scope.md#what-runs-where)), so *Rappels* is one sentence. Medium and compact: single column, same order.

## Content hierarchy

Sections in the order they're needed: budget behavior first (rare but important), reminders (set once), data (occasional), account (rare). No section is bigger than another.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Lists](../components/system-components.md#lists), [Dividers](../components/system-components.md#dividers), [Selection controls](../components/system-components.md#selection-controls) (switches, radios), [Menus and selects](../components/system-components.md#menus-and-selects), [Date and time pickers](../components/system-components.md#date-and-time-pickers), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Buttons](../components/system-components.md#buttons), [Progress and loading](../components/system-components.md#progress-and-loading), [Snackbars](../components/system-components.md#snackbars), [Sync status](../components/pocket-components.md#sync-status).

## States

| State | What shows |
|---|---|
| **Notifications not allowed** (Android 13+ permission denied) | The *Rappels* block shows a row on top: *Les notifications sont désactivées pour Pocket.* with *Autoriser* (opens the system permission prompt or the app's notification settings). Switches stay usable and take effect once allowed. |
| **Exact alarms not allowed** | Reminders still fire, possibly a few minutes late; no message (Pocket's reminders don't need exactness). |
| **Exporting** | The row shows a `LoadingIndicator` and *Préparation de l'export…*; other rows stay usable. |
| **Export failed** | Snackbar *L'export n'a pas abouti.* with *Réessayer*. |
| **Offline (Android)** | Start day and default account need the server: rows disabled with *Disponible en ligne*. Reminders work (local). Export disabled. |
| **Offline (web)** | App-level banner; everything disabled except *Se déconnecter*. |
| **Log out with unsent operations** | Dialog *2 opérations ne sont pas encore envoyées* / *Si tu te déconnectes maintenant, elles seront perdues.* / *Se déconnecter quand même*, *Annuler* ([Confirmation dialogs](../09-content.md#confirmation-dialogs)). |
| **Log out, nothing pending** | No dialog: logs out and opens [Login](login.md). |

## Interactions

| Target | Gesture | Result |
|---|---|---|
| *Début du mois* | Tap | Start-day sheet, then the confirm dialog on save. |
| *Compte par défaut* | Tap | Account select. |
| Reminder switch | Tap | On / off (`TOGGLE_ON` / `TOGGLE_OFF`); schedules or cancels the local notification. |
| Reminder row | Tap | Time picker (and day select for the check-in). |
| Export row | Tap | Starts the export. |
| *Se déconnecter* | Tap | Logs out (with the dialog when operations are pending). |
| Back | Tap / gesture | Home. |

**Web keyboard:** standard form order; selects open with `Space`/`Enter`.

## Motion

Switch thumb (spatial.fast). Sheets and dialogs per the system components. Nothing else.

## Accessibility

- Headings: *Réglages* (h1), section titles (h2).
- Rows expose their current value: *Début du mois, le 5.* / *Rappel du soir, activé, à 20 h 30, si rien n'est noté.*
- Switch rows are a single target with the switch state announced (the whole row toggles).

## Copy

From [09-content.md](../09-content.md): *Réglages*, *Compte par défaut*, *Exporter en CSV*, *Exporter en JSON*, *Export prêt*, *Ouvrir*, *Réessayer*, the log-out dialog, notification channel names *Rappels* and *Clôture du mois*.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): *Budget*, *Début du mois*, *Le 5 (5 déc. → 4 janv.)*, *Le 1er du mois*, *Un autre jour*, *Rappels* (as section title), *Rappel du soir*, *À 20:30, si rien n'est noté*, *Point de la semaine* (row), *Dimanche à 19:00*, *Clôture du mois* (row), *Le lendemain de la fin du mois*, *Données*, *Exporter toutes tes données*, *Compte* (section), *Se déconnecter*, *Serveur : …*, *Synchronisé à 14:32*, *Décembre ira du 5 décembre au 4 janvier.*, *Changer le début du mois ?*, *Les mois clôturés ne changent pas. Décembre ira du 1er au 31 décembre, et les montants des lignes hebdomadaires seront recalculés.*, *Changer*, *Les rappels se règlent dans l'appli Android.*, *Les notifications sont désactivées pour Pocket.*, *Autoriser*, *Préparation de l'export…*, *L'export n'a pas abouti.*, *Disponible en ligne*.
