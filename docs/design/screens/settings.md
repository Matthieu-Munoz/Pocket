# Settings (Réglages)

[Motion decisions](../motion/coverage.md#interaction-settings.select.choose-a-new-budget-start-day) · [Play the reference](../motion-library.html#interaction-settings.select.choose-a-new-budget-start-day) · `pnpm motion:find settings`

**Answers:** how is Pocket set up, and how do I get my data out?

The v1 settings and nothing more ([Settings (v1)](../../spec/02-concepts.md#settings-v1)): budget month start day, default account, reminders (Android), export; and with local-first, _Synchronisation_ (with _Appareils_ and the 12 words, or the backups when sync is off), _Sécurité_ (the app lock, Android) and _Compte Google_. Theme follows the phone, so there is no theme setting (D10). Groups, lines, accounts and pots are managed where they live (Plan, Comptes), not here.

Routes: Android `/settings`, web `/settings`.

## Entry points

- Android: the `settings` icon in Home's header.
- Web: sidebar _Réglages_, pinned at the bottom.
- Web, before _Premiers pas_ has begun: every other page of the app opens [the tour](setup.md#the-tour), then setup; `/settings` stays (like `/phrase` and `/pair`), so _Synchronisation_, _Appareils_ and _Compte Google_ are within reach.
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
│  Synchronisation                         │ sync on (off: the backup tools)
│  ┌──────────────────────────────────────┐│
│  │ Synchroniser mes appareils      [●]  ││ switch; meta carries the state
│  │ Chiffrée de bout en bout · à jour    ││
│  │──────────────────────────────────────││
│  │ Appareils                          3 ││ ► devices.md
│  │──────────────────────────────────────││
│  │ Mots de récupération      Notés      ││ ► recovery-phrase.md
│  │──────────────────────────────────────││
│  │ ⚿ Changer mes mots de récupération   ││
│  └──────────────────────────────────────┘│
│                                          │
│  Sécurité                                │
│  ┌──────────────────────────────────────┐│
│  │ Verrouiller Pocket              [○]  ││ app lock, off by default
│  │ Empreinte ou code du téléphone, à    ││
│  │ l’ouverture et après 5 minutes sans  ││
│  │ Pocket.                              ││
│  └──────────────────────────────────────┘│
│                                          │
│  Mes données                             │
│  ┌──────────────────────────────────────┐│
│  │ ⤓ Exporter en CSV                    ││
│  │──────────────────────────────────────││
│  │ ⤓ Exporter en JSON                   ││
│  └──────────────────────────────────────┘│
│  Ce fichier est lisible par qui l’ouvre. │ bodySmall, pencil, `visibility`
│                                          │
│  Compte Google                           │
│  ┌──────────────────────────────────────┐│
│  │ ⇥ Se déconnecter                     ││
│  │──────────────────────────────────────││
│  │ ⧉ Se déconnecter partout             ││
│  │──────────────────────────────────────││
│  │ ⊖ Supprimer mon compte               ││
│  └──────────────────────────────────────┘│
│                                          │
│                                          │
│  ┌──────────────────────────────────────┐│
│  │ Pocket 0.1.0 (1234)                  ││ version row (App update)
│  │ À jour     Rechercher une mise à jour││
│  └──────────────────────────────────────┘│
│  Serveur : pocket.exemple.fr             │ bodySmall, pencil (server host)
│  Confidentialité                         │ text button, /confidentialite
│  Synchronisé à 14:32                     │
└──────────────────────────────────────────┘
```

- Grouped settings blocks use `surfaceContainerLow` ([Surfaces](../02-color.md#surfaces-the-page-model)); rows are list rows with hairline dividers inside a block, with no trailing chevron ([Lists](../components/system-components.md#lists)): the value under the label says what a tap changes.
- A reminder row with a time (_Rappel du soir_, _Point de la semaine_) has two targets, each at least 48 dp: its value line (_à 20 h 30_) opens the time picker (for _Point de la semaine_, a sheet with a day select and a time picker), and the rest of the row toggles the switch. Those two rows are therefore taller than _Clôture du mois_, which has no value to open (polish round, AM7).
- The footer starts with _Confidentialité_ (text button, as on the sign-in screen), which opens `/confidentialite` in the browser.
- The version row and the footer show the version, the server and the last sync, for support and trust. The server host shown is the configured one; the wireframe's is a placeholder.
- The order is the design pass's: _Synchronisation_ between _Rappels_ and _Mes données_, _Sécurité_ after it, then _Compte Google_, before the footer.

### Start day

Tapping _Début du mois_ opens a sheet:

```
│  Début du mois                           │
│  ( ) Le 1er du mois                      │
│  (●) Le 5                                │
│  ( ) Un autre jour   [ 27 ▾ ]            │
│                                          │
│  Décembre ira du 5 décembre au 4 janvier.│ live preview
│  [            Enregistrer             ]  │ full-width primary button
```

On Android the sheet has one full-width primary _Enregistrer_ and no _Annuler_: drag, back and a scrim tap dismiss it ([Bottom sheets](../components/system-components.md#bottom-sheets)). On web medium+ the same form is a dialog ending with _Annuler_ and a filled _Enregistrer_ ([Dialogs](../components/system-components.md#dialogs)).

Changing the day asks once, naming the transition month: _Changer le début du mois ?_ / _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er._ / _Changer_, _Annuler_. The new day applies from the next budget month; the current month keeps its dates, so nothing on screen changes mid-month, and closed months never change ([Budget month](../../spec/02-concepts.md#budget-month)). The sheet previews the same sentence live as a day is picked.

### Starting again from today's balances

In the first month of a budget set up before setup ended on [what is still to come](setup.md#step-4-what-is-still-to-come), _Budget_ has one more row, under _Début du mois_: _Repartir de tes soldes d’aujourd’hui_ / _Possible jusqu’au 4 janvier_ (the month's last day). It opens the same step as [Home's offer](home.md#starting-again-from-todays-balances), whether or not _Plus tard_ was tapped there. It goes once the month has restarted, on this device or another, was closed, or is over.

### Default account

A select of active accounts (archived ones excluded); changing it takes effect on the next Add. Lines with their own default keep it.

### Export

_Exporter en CSV_ / _Exporter en JSON_ generate the full export (all operations, lines, accounts, pots, snapshots). Pattern: [Export](../patterns.md#export).

- Android: progress in place of the row's icon, then the system's folder picker (Storage Access Framework, opening on Downloads) to save the file (`pocket-export-2026-12-10.zip` for CSV, one file per table; `.json` for JSON). Then snackbar _Export prêt_ with _Ouvrir_, which opens the file with the system's chooser (patterns.md § Export). Cancelling the picker saves nothing and shows nothing.
- Web: the browser download starts; snackbar _Export prêt_.

### Synchronisation

The section, its two shapes (sync on: the switch, _Appareils_, the 12 words; sync off: the backup tools), and turning sync on and off: [sync.md](sync.md). _Appareils_ opens [devices.md](devices.md); _Mots de récupération_ and _Changer mes mots de récupération_ open [recovery-phrase.md](recovery-phrase.md); the backup rows, [backup.md](backup.md).

### Appareils

Android: a row of _Synchronisation_ with the count, opening its own screen. Web: a section of this page after _Synchronisation_. Both in [devices.md](devices.md).

### Sécurité

Android only: the switch _Verrouiller Pocket_ and its help, or the row saying the phone has no screen lock. [app-lock.md](app-lock.md).

### Compte Google

The signed-in account ([accounts design](../../superpowers/specs/2026-12-08-google-accounts-design.md#leaving-deletion-and-export), adapted by [local-first § 8.5](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#85-signing-out-switching-users-deleting-the-account)): its picture, name and address, then _Se déconnecter_ (`logout`), _Se déconnecter partout_ (`devices`), _Supprimer mon compte_ (`person_remove`). Both apps.

- **_Se déconnecter_, sync on:** _Se déconnecter ?_ / _Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils._ / _Annuler_, _Se déconnecter_. Unsent changes are sent first: online, opening the dialog asks the device to send them (on the web, through the tab that holds the store), and _Se déconnecter_ waits for it, 10 s at most. Any left (offline, or the server refused them) exist nowhere else, so the dialog lists them and asks for a deliberate loss (wave LB, decided at its merge): a second paragraph, _3 modifications ne sont pas encore envoyées. Reconnecte-toi en ligne d’abord, ou elles seront perdues._; _Exporter mes données_ (the plain export, so the changes can be kept; shown once the device can make it, local-only's LO2); the field _Écris SUPPRIMER pour confirmer_; and _Se déconnecter_ error-colored, enabled once the word matches. The dialog stays open after the export, which ends with its snackbar (_Export prêt_, or _L’export n’a pas abouti._). Both apps.
- **_Se déconnecter_ on the data home, sync off:** this phone is the only copy. _Se déconnecter et effacer ton budget ?_ / _Ce téléphone en est la seule copie. Enregistre d’abord une sauvegarde chiffrée._, the button _Enregistrer une sauvegarde_ (`save`, [backup.md](backup.md)), the field _Écris SUPPRIMER pour confirmer_, then _Annuler_ and _Se déconnecter_ (error-colored, enabled once the word matches).
- **On Android, a sign-out with a field is a form sheet** (_Phase 7, decided 15 December on the owner's delegation_, audit item 16): the two cases above that ask for _Écris SUPPRIMER pour confirmer_ open a [bottom sheet](../components/system-components.md#bottom-sheets), not an `AlertDialog` (whose actions must stay its own text buttons, D31, [pocket-controls](../components/pocket-controls.md#buttons)). It holds the same title and body, _Exporter mes données_ or _Enregistrer une sauvegarde_, Pocket's text field, and one full-width primary button _Se déconnecter_, enabled once the word matches; no _Annuler_ (drag, back and a scrim tap dismiss it). The plain sign-out, with nothing unsent, stays a dialog. The web keeps its dialog.
- **_Se déconnecter partout_:** deletes every session of the account; the other devices then behave as with an expired session ([sign-in.md](sign-in.md)), and this one signs out as above.
- **_Supprimer mon compte_:** _Supprimer ton compte ?_ / _Ton compte et la copie chiffrée de ton budget seront supprimés dans 30 jours. Reconnecte-toi avant pour annuler._ with the field _Écris SUPPRIMER pour confirmer_, _Annuler_, _Supprimer_. After the request, the device asks _Supprimer aussi les données de ce téléphone ?_ (the web: _de ce navigateur ?_) with _Garder_ (focused: keeping them is the default) and _Supprimer_. On Android it is a form sheet with Pocket's field and one primary _Supprimer_, as the sign-out with a field (_Phase 7, decided 15 December on the owner's delegation_, audit item 16 applied to the other confirmation with a field).
- One Google account per installed app: another account can sign in only once this one's data is removed, by signing out.

### App update (Android)

The version row reads _Pocket [version] ([build])_ (`versionName` and `versionCode`), with _À jour_ under it, or _Nouvelle version disponible_ once the server publishes a newer build. Its action is _Rechercher une mise à jour_ (a check now; nothing new: snackbar _Pocket est à jour._), or _Installer_ when a newer build is known. Pocket also checks at launch, at most every 6 hours and never on the quick-add shortcut's cold start; a newer build shows the dialog _Nouvelle version de Pocket_ / _Elle s’installe par-dessus l’actuelle. Tes données sont conservées._ with _Installer_ and _Plus tard_ (_Plus tard_ waits for the next build).

_Installer_ downloads the APK in place (_Téléchargement… [n] %_ under the row), checks its SHA-256 against the published one, then hands it to Android's installer. Failures stay on the row with _Réessayer_: _Le téléchargement n’a pas abouti._, or _Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé._ When Pocket may not install apps yet: _Autorise Pocket à installer des applis pour finir la mise à jour._ with _Ouvrir les réglages_ (the system's _Installer des applis inconnues_ page for Pocket); back from it, the install resumes. Android's installer cancelled, _Installer_ opens it again; if it can't open: _L’installation n’a pas pu s’ouvrir. Rien n’a été installé._ with _Réessayer_. Offline: the action is disabled with _Disponible en ligne_. The web has no version row: its footer reads _Pocket [version], synchronisé à [heure]_.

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
│            │  Synchronisation                                           │
│            │  Synchroniser mes appareils                          [●]   │
│            │  Chiffrée de bout en bout · à jour                         │
│            │  Mots de récupération                           Notés  ›   │ opens the words
│            │  [Changer mes mots de récupération]                        │ secondary button
│            │                                                            │
│            │  Appareils                                                 │ devices.md
│            │  Firefox sur Mac     Cet appareil                     ⋮    │
│            │  Pixel 8             Vu aujourd’hui                   ⋮    │
│            │                                                            │
│            │  Mes données                                               │
│            │  Exporter toutes tes données     [Exporter en CSV]         │
│            │                                  [Exporter en JSON]        │
│            │  Ce fichier est lisible par qui l’ouvre.                   │
│            │                                                            │
│            │  Compte Google                                             │
│            │  Se déconnecter · Se déconnecter partout ·                 │
│            │  Supprimer mon compte                                      │
│            │                                                            │
│            │  Confidentialité                                           │ text button, /confidentialite
│            │  Pocket 0.1.0, synchronisé à 14:32                         │
└────────────┴────────────────────────────────────────────────────────────┘
```

Web has no notifications in v1 ([What runs where](../../spec/04-v1-scope.md#what-runs-where)), so _Rappels_ is one sentence: no switches and no time picker on web. The web is always synced, so its switch only turns sync off ([sync.md](sync.md#turning-sync-off)), and it has no _Sécurité_ section. Medium and compact: single column, same order. _Confidentialité_ (text button, as on the sign-in card) opens `/confidentialite` above the version line: the only way there once signed in (Phase 7, G-28).

While the first month can still start from today's balances, _Budget_ ends with _Repartir de tes soldes d’aujourd’hui_, _Possible jusqu’au 4 janvier_ under it, and a secondary button _Repartir_ on the right that opens `/setup/already`.

## Découvrir Pocket

A row under the last section, _Découvrir Pocket_ / _Le tour, et tout ce que Pocket sait faire_, opens a page of its own (`/decouvrir` on both apps; onboarding round, 28 December 2026):

- _Refaire le tour_ first, which plays [the tour](setup.md#the-tour) again and stores nothing in the budget.
- Then every feature under _Prévoir_, _Noter_, _Voir_, _Faire le point_, _Garder_. A row opens the real place; one whose place isn't there yet doesn't press.
- What was already tried on this device is in ink, the rest in pencil, the app's own code for real and planned. No count, no percentage, nothing to complete.

Copy: [09-content.md § Découvrir Pocket](../09-content.md#découvrir-pocket).

## Content hierarchy

Sections in the order they're needed: budget behavior first (rare but important), reminders (set once), sync and security (set once, checked now and then), data (occasional), the account. No section is bigger than another.

## Components

[Top app bars](../components/system-components.md#top-app-bars), [Lists](../components/system-components.md#lists), [Dividers](../components/system-components.md#dividers), [Selection controls](../components/pocket-controls.md#selection-controls) (switches, radios), [Menus and selects](../components/system-components.md#menus-and-selects), [Date and time pickers](../components/system-components.md#date-and-time-pickers) (time picker, Android only), [Bottom sheets](../components/system-components.md#bottom-sheets), [Dialogs](../components/system-components.md#dialogs), [Buttons](../components/pocket-controls.md#buttons), [Progress and loading](../components/system-components.md#progress-and-loading), [Snackbars](../components/system-components.md#snackbars), [Sync status](../components/pocket-components.md#sync-status).

## States

| State                                                         | What shows                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Notifications not allowed** (Android 13+ permission denied) | The _Rappels_ block shows a row on top: _Les notifications sont désactivées pour Pocket._ with _Autoriser_ while Android hasn't asked yet (opens the system prompt), or _Ouvrir les réglages_ once refused (opens the app's notification settings). Switches stay usable and take effect once allowed. |
| **Exact alarms not allowed**                                  | Reminders still fire, possibly a few minutes late; no message (Pocket's reminders don't need exactness).                                                                                                                                                                                               |
| **Exporting**                                                 | The row shows a `LoadingIndicator` and _Préparation de l’export…_; other rows stay usable.                                                                                                                                                                                                             |
| **Export failed**                                             | Snackbar _L’export n’a pas abouti._ with _Réessayer_.                                                                                                                                                                                                                                                  |
| **Offline**                                                   | Every setting and the export work offline on both apps (the web saves in this browser); only turning sync on or off, adding or removing a device, changing the 12 words and the account's actions say _Disponible en ligne_, under the row's label.                                                    |
| **Sync off**                                                  | _Synchronisation_ shows the backup tools; no _Appareils_.                                                                                                                                                                                                                                              |

## Interactions

| Target                                                             | Gesture       | Result                                                                                                                |
| ------------------------------------------------------------------ | ------------- | --------------------------------------------------------------------------------------------------------------------- |
| _Début du mois_                                                    | Tap           | Start-day sheet, then the confirm dialog on save.                                                                     |
| _Repartir de tes soldes d’aujourd’hui_                             | Tap           | [Setup’s last step](setup.md#step-4-what-is-still-to-come), opened for a restart; back returns here.                  |
| _Compte par défaut_                                                | Tap           | Account select.                                                                                                       |
| Reminder switch                                                    | Tap           | On / off (`TOGGLE_ON` / `TOGGLE_OFF`); schedules or cancels the local notification.                                   |
| Reminder row                                                       | Tap           | Time picker (and day select for the check-in).                                                                        |
| Export row                                                         | Tap           | Starts the export.                                                                                                    |
| Version row action                                                 | Tap           | _Rechercher une mise à jour_ checks now; _Installer_ downloads and installs.                                          |
| Sync switch, _Appareils_, _Mots de récupération_, backup rows      | Tap           | As in [sync.md](sync.md), [devices.md](devices.md), [recovery-phrase.md](recovery-phrase.md), [backup.md](backup.md). |
| _Verrouiller Pocket_                                               | Tap           | [app-lock.md](app-lock.md).                                                                                           |
| _Se déconnecter_, _Se déconnecter partout_, _Supprimer mon compte_ | Tap           | Their dialogs ([Compte Google](#compte-google)).                                                                      |
| Back                                                               | Tap / gesture | Home.                                                                                                                 |

**Web keyboard:** standard form order; selects open with `Space`/`Enter`.

## Motion

Switch thumb (spatial.fast). Sheets and dialogs per the system components. Nothing else.

## Accessibility

- Headings: _Réglages_ (h1), section titles (h2).
- Rows expose their current value: _Début du mois, le 5._ / _Rappel du soir, activé, à 20 h 30, si rien n’est noté._
- Switch rows are a single target with the switch state announced (the whole row toggles): _Synchroniser mes appareils, activé, chiffrée de bout en bout, à jour._ The reminder rows with a time are the exception above: the value is its own button (_Heure du rappel du soir, 20 h 30_).
- The account's destructive actions are buttons; their dialogs put focus on _Annuler_ (on _Garder_ for the phone's data after deleting the account).

## Copy

From [09-content.md](../09-content.md): _Réglages_, _Compte par défaut_, _Exporter en CSV_, _Exporter en JSON_, _Export prêt_, _Ouvrir_, _Réessayer_, notification channel names _Rappels_ and _Clôture du mois_.

Screen-specific strings (in [09-content.md](../09-content.md#screen-copy)): _Budget_, _Début du mois_, _Le 5 (5 déc. → 4 janv.)_, _Le 1er du mois_, _Un autre jour_, _Rappels_ (as section title), _Rappel du soir_, _À 20:30, si rien n’est noté_, _Point de la semaine_ (row), _Dimanche à 19:00_, _Clôture du mois_ (row), _Le lendemain de la fin du mois_, _Mes données_, _Exporter toutes tes données_, _Serveur : …_, _Synchronisé à 14:32_, _Décembre ira du 5 décembre au 4 janvier._, _Décembre : 5 déc. → 4 janv._, _Changer le début du mois ?_, _Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er._, _Changer_, _Les rappels se règlent dans l’appli Android._, _Les notifications sont désactivées pour Pocket._, _Autoriser_, _Ouvrir les réglages_, _Préparation de l’export…_, _L’export n’a pas abouti._, _Disponible en ligne_, and the update's strings (09-content § App update). Local-first's sections: 09-content [Settings: Synchronisation, Appareils, Sécurité](../09-content.md#settings-synchronisation-appareils-sécurité), [Account](../09-content.md#account-signing-out-and-deleting) and [Confirmation dialogs](../09-content.md#confirmation-dialogs).
