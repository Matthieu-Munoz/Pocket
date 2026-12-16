# Synchronisation: the section, turning it on and off, the data home

[Motion decisions](../motion/coverage.md#interaction-sync.sync.inspect-the-sync-label) · [Play the reference](../motion-library.html#interaction-sync.sync.inspect-the-sync-label) · `pnpm motion:find sync`

**Answers:** is my budget on my other devices, and where does it live when it isn't?

Each Pocket has one mode ([design § 8](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#8-cloud-sync-on-and-off-and-the-data-home)). **On** (the default): every paired device holds the budget, and the server relays it encrypted. **Off**: one Android phone holds it, the data home; other devices show where it is instead of figures. Turning it on happens on the data home; turning it off from any device saves a backup first, then deletes the server's copy. Two budgets are never merged.

Design pass boards: [Synchronisation](local-first/canvas/SyncSettings.dc.html), [Turning sync off](local-first/canvas/SyncOff.dc.html), [The data home](local-first/canvas/DataHome.dc.html). Lanes: keys-ux (the section's status, rows and _Repartir de zéro_), local-only (the switch, both flows, the data home, the old phone), mobile-store (the key-missing check, in [backup.md](backup.md#store-present-key-missing)).

Routes: the section is part of `/settings` on both apps. Android: the upload `/sync/upload` (`?keep=1` for the old phone's _Garder les données de cet appareil_), turning off `/sync/off/[step]` (steps 1 and 2; step 3 is the native dialog over step 2); the web turns it off in one dialog over the page. The data home replaces the whole app on the web, at any URL (no navigation). On Android the data home, the stopped phone and the old phone share `/sync/elsewhere`, a root route that replaces Home (no tabs; back leaves the app).

## The section in Réglages

Between _Rappels_ and _Mes données_, built like the other blocks: one switch row whose meta carries the state, value rows, action rows with a leading icon ([settings.md](settings.md)).

```
Sync on (Android)                              Sync off (Android, the data home)
┌──────────────────────────────────────────┐   ┌──────────────────────────────────────────┐
│  Synchronisation                         │   │  Synchronisation                         │
│  ┌──────────────────────────────────────┐│   │  ┌──────────────────────────────────────┐│
│  │ Synchroniser mes appareils      [●]  ││   │  │ Synchroniser mes appareils      [○]  ││
│  │ Chiffrée de bout en bout · à jour    ││   │  │ Ton budget est seulement sur ce      ││
│  │──────────────────────────────────────││   │  │ téléphone.                           ││
│  │ Appareils                          3 ││   │  │──────────────────────────────────────││
│  │──────────────────────────────────────││   │  │ Sauvegarde chiffrée                  ││
│  │ Mots de récupération      Notés      ││   │  │ Dernière : le 1er déc.               ││
│  │──────────────────────────────────────││   │  │──────────────────────────────────────││
│  │ key  Changer mes mots de récupération││   │  │ save  Sauvegarder maintenant         ││
│  └──────────────────────────────────────┘│   │  │──────────────────────────────────────││
│                                          │   │  │ settings_backup_restore  Restaurer   ││
│  …Mes données, Compte Google…            │   │  │   une sauvegarde                     ││
│  Repartir de zéro                        │   │  └──────────────────────────────────────┘│
└──────────────────────────────────────────┘   └──────────────────────────────────────────┘
```

- **Sync on:** the switch row's meta is _Chiffrée de bout en bout_ then the state, in the range line's words, so a state reads the same on Home and here: _à jour_ (`cloud_done`), _envoi…_ (`sync`), _hors ligne · 3 en attente_ (`cloud_off`), _3 non envoyées_ (`sync_problem`, error color on the icon only). _Appareils_ opens [devices.md](devices.md); _Mots de récupération_ opens [recovery-phrase.md](recovery-phrase.md) (_Pas encore notés_ in ink, weight 500, until checked); _Changer mes mots de récupération_ asks first.
- **Sync off:** the section becomes the backup tools ([backup.md](backup.md)): _Sauvegarde chiffrée_ with the last one's date (_Jamais_ before the first), _Sauvegarder maintenant_, _Restaurer une sauvegarde_.
- **_Repartir de zéro_** (sync on only) is the page's last item, error-colored text under the export it tells you to do first. It asks _Repartir de zéro ?_ with the typed word _RECOMMENCER_ (accents and case ignored); the button wakes only once the word matches. It deletes the budget from every device and the server and makes a new key ([design § 6.5](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#65-a-lost-key-means-lost-data)); then setup starts.
- **Web:** two-column rows; the _Mots de récupération_ row ends with `chevron_right`, noted or not: it opens the words, while the secondary button _Changer mes mots de récupération_ under it changes them (Phase 7, G-15). The devices are their own section after this one ([devices.md](devices.md#web-layout)). The web is always on, so its switch only turns sync off.

**Status sheet.** From Home's range line in the failed or queued state (as today, [patterns.md](../patterns.md#sync-status)): _Pas encore envoyées_, the unsent operations as rows with `sync_problem`, and _Réessayer_. When records can't be read here (a newer version of Pocket wrote them, or a restored copy brought back rows of an older key), a line with `info` above _Réessayer_: _3 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté._ (the quarantine: kept, not shown, not lost; it promises no update, which wouldn't open an older key's rows).

## Turning sync on

Only on the data home, online ([design § 8.2](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#82-turning-cloud-sync-on)).

1. The switch opens a sheet: `sync_lock`, _Activer la synchronisation ?_, _Ton budget est chiffré sur ce téléphone, puis envoyé : le serveur ne peut pas le lire. Ensuite, tu pourras ajouter ton ordinateur ou un nouveau téléphone._, _Annuler_, _Activer_. On Android (wave LD fixes, approved 14 December) the sheet ends with _Activer_ as its one full-width primary and has no _Annuler_: drag, back and the scrim cancel (D31).
2. No 12 words yet: the words' screen, _C’est noté_ ([recovery-phrase.md](recovery-phrase.md)).
3. The encrypted upload, full screen with nothing to tap: `cloud_upload`, _Envoi chiffré de tes données… 42 %_, a determinate bar. It resumes if the app is closed.
4. Back in _Réglages_: the snackbar _Synchronisation activée_, and at the top of the section a card, `laptop_mac` _Ajoute ton ordinateur : ouvre pocket-app.fr et scanne le code._ with _Ajouter un appareil_. The card stays until a second device is added.

Offline, the switch says _Disponible en ligne_.

## Turning sync off

From any device, online ([design § 8.3](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#83-turning-cloud-sync-off)). Three steps: screens on Android, one dialog on the web, both led by the setup's progress component ([Setup progress](../components/pocket-components.md#setup-progress), _Étape 1 sur 3_, the current segment on the highlighter).

```
Step 1                                     Step 2                                     Step 3
┌──────────────────────────────────────┐   ┌──────────────────────────────────────┐   ╭──────────────────────────────────╮
│ ←  Étape 1 sur 3                     │   │ ←  Étape 2 sur 3                     │   │ Désactiver la synchronisation ?  │
│ Quel appareil garde ton budget ?     │   │ Sauvegarde chiffrée                  │   │ Les autres appareils ne verront  │
│ (●) Pixel 8          phone_android   │   │ [✓] Enregistrer une sauvegarde       │   │ plus tes données. La copie       │
│     Cet appareil                     │   │     d’abord                          │   │ chiffrée sur le serveur sera     │
│ ( ) Pixel 6          phone_android   │   │ Après ça, Pixel 8 sera la seule      │   │ supprimée.                       │
│     Vu le 3 nov.                     │   │ copie de ton budget. La sauvegarde   │   │         Annuler    Désactiver    │
│                                      │   │ s’ouvre avec tes 12 mots.            │   ╰──────────────────────────────────╯
│                                      │   │ lock pocket-2026-12-11.pocket        │   a dialog over step 2;
│ [           Continuer            ]   │   │ [           Continuer            ]   │   Désactiver in error color text
└──────────────────────────────────────┘   └──────────────────────────────────────┘
```

| Step | What shows                                                                                                                                                                                 | Rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | _Quel appareil garde ton budget ?_: Android devices only, this one first and preselected (_Cet appareil_), the others with their _Vu_ meta.                                                | Checked on _Continuer_: the chosen phone must be online and caught up, or the step shows, with `error`, _Pixel 6 doit être en ligne et à jour. Ouvre Pocket dessus, puis réessaie._ and the person stays on it. A phone that hasn't pulled the newest change is listed disabled, its meta _Pas à jour : ouvre Pocket sur ce téléphone._; this device sends its own changes before the list is read, so a phone that lacks them is said behind here, not at step 3 (Phase 7, G-30); a phone stopped when sync last went off isn't listed (wave LD fixes, approved 14 December).                                                                                                                 |
| 2    | _Sauvegarde chiffrée_: the checkbox _Enregistrer une sauvegarde d’abord_, checked by default; its help; the file's name (`lock` _pocket-2026-12-11.pocket_), so it's clear what comes out. | Unchecking is the deliberate tap: it shows, with `warning`, _Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget._ and _Continuer_ stays available. Checked, _Continuer_ saves the file first (Android's save dialog, [backup.md](backup.md)); with no 12 words yet, they come first.                                                                                                                                                                                                                                                                                                                                                                                                |
| 3    | The one confirmation, _Désactiver la synchronisation ?_, focus on _Annuler_.                                                                                                               | _Désactiver_: the server keeps the chosen phone as the data home and deletes its copy. Back in _Réglages_, the section shows the backup tools and the file just saved; snackbar _Synchronisation désactivée_. The server refuses a phone that isn't caught up: _Pixel 8 n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie._ and the step stays. From a device that isn't the chosen phone, its own changes the relay took after the phone's last pull stay on it as unsent: it shows them on its "after" screen (a browser: the data-home screen, _2 modifications n’ont peut-être pas atteint Pixel 8._, their export those changes only) (wave LD fixes, approved 14 December). |

**Android, approved (wave LD fixes, 14 December):** this phone is never shown _Pas à jour_ in step 1: it sends and pulls at _Désactiver_. The server refusing a stopped phone (a race) shows _Pixel 6 ne peut plus garder ton budget. Choisis un autre téléphone._ on step 2, and the person stays on it.

**Web:** one dialog, the three steps in place, a back arrow (_Retour_) from step 2. Step 1 has no browser in its list and nothing preselected: `info` _Un navigateur ne peut pas être la seule copie : choisis un téléphone._, then the phones with their _Vu_ meta; _Continuer_ waits for a choice. Step 2 downloads the backup itself (the browser holds the whole budget). Step 3 is the dialog's last step, not a second dialog; its buttons _Annuler_, _Désactiver_.

### The other phones, afterwards

At their next contact, the other Android devices get a full screen in place of Home, `cloud_off`:

- _Synchronisation désactivée sur Pixel 8_ / _Ton budget est maintenant seulement sur Pixel 8. Ce téléphone n’en a plus qu’une ancienne copie._ / _Exporter mes données_ (`download`, tonal, first) and _Supprimer les données de cet appareil_ (error-colored text). Deleting asks _Supprimer les données de ce téléphone ?_ / _Exporte-les d’abord si tu veux les garder. Ça ne peut pas être annulé._ / _Annuler_, _Supprimer_.
- **With unsent changes**, a card above the actions until they are exported or deleted: `sync_problem` _3 modifications n’ont pas pu être envoyées : la synchronisation a été désactivée sur Pixel 8._ / _Exporter ces modifications_, _Les supprimer_ (error-colored text). Never deleted without _Supprimer ces 3 modifications ?_ / _Elles ne sont que sur ce téléphone._ / _Annuler_, _Supprimer_.

A phone stopped this way stays on this screen once sync is back on: its old copy never syncs again (it may hold changes deleted here, or a budget since started over). Deleting its data is the way to pair it again.

**Approved (wave LD fixes, 14 December):**

- **Sync turned off from this phone**, another chosen as the home: the card reads _3 modifications n’ont peut-être pas atteint Pixel 8._ (one: _1 modification n’a peut-être pas atteint Pixel 8._), since nothing shows the home pulled them. The sentence above stays for sync turned off on another device. _Exporter ces modifications_ saves those changes alone, in the plain export's format.
- **Sync back on:** the body becomes _La synchronisation est de nouveau activée. Ce téléphone n’en a plus qu’une ancienne copie._ and the one primary, full width at the bottom, is _Ajouter cet appareil_: it deletes this copy (with unsent changes, _Supprimer les données de ce téléphone ?_ and the typed _SUPPRIMER_ first), then the phone pairs. _Exporter mes données_ stays; _Supprimer les données de cet appareil_ goes (the primary does it).
- A stopped copy is never resumed: if its store is moved aside (a lost key), the phone pairs anew instead of bringing it back; the aside's unsent changes stay counted for the sign-out.
- Back in the foreground, the screen reads the mode again: a variant that changed shows, and a phone the mode lets back in goes Home.

A browser shows the data-home screen below; its _Se déconnecter_ opens Réglages' sign-out dialog (unsent changes: _Exporter mes données_ and the typed _SUPPRIMER_).

**A stopped browser, sync back on** (web; wave LD fixes, approved 14 December). A browser whose copy froze when sync went off never resumes it (the server refuses its pushes too). The data-home screen's layout, `sync` in the pocket shape: _La synchronisation est de nouveau activée._ / _Ce navigateur n’a qu’une ancienne copie de ton budget. Ajoute-le de nouveau pour retrouver tes données._ With unsent changes, a card that always says how many (_3 modifications n’ont pas pu être envoyées._: with sync back on, nothing names the phone it was turned off from; turned off from here, _2 modifications n’ont peut-être pas atteint Pixel 8._; Phase 7, G-19), then _Exporter ces modifications_. Then the primary _Ajouter ce navigateur_: it deletes this browser's copy (with unsent changes, after _Supprimer ces 3 modifications ?_ and _SUPPRIMER_ typed) and goes on to pairing. _Se déconnecter_ in the top bar.

## The data-home screen

With sync off, a new browser or phone that signs in finds the budget on one phone only ([design § 8.4](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#84-a-new-device-while-cloud-sync-is-off)). It gets a calm full screen in place of Home, never over figures: the pocket shape with one icon, what happened, the one thing to do, and a way out that fits the platform.

```
┌──────────────────────────────────────────┐
│ ⌓ pocket                  Se déconnecter │ web only (no sidebar: nothing to show)
│                                          │
│              ╭─────────╮                 │ pocket shape, smartphone
│              │    ▯    │                 │
│              ╰─────────╯                 │
│  Tes données sont sur un autre appareil  │ headlineSmall
│  Ton Pocket est sur ton téléphone Pixel 8│ bodyLarge
│  (vu il y a 2 jours). La synchronisation │
│  est désactivée, donc cet appareil ne    │
│  peut pas les voir.                      │
│  ╭──────────────────────────────────────╮│ note, settings icon
│  │ Pour les retrouver ici : sur ton     ││
│  │ téléphone, ouvre [Réglages ›         ││ the path on a tinted token,
│  │ Synchronisation] et active-la. Puis  ││ weight 600: a place, not a link
│  │ reviens ici.                         ││
│  ╰──────────────────────────────────────╯│
│  [   J’ai activé la synchronisation   ]  │ primary
│  install_mobile  Installer l’app Android │ web; Android: Je n’ai plus ce téléphone
└──────────────────────────────────────────┘
```

- **_J’ai activé la synchronisation_** asks the server again. Sync on: straight on to adding this device ([pairing.md](pairing.md)). Still off: the snackbar _La synchronisation est toujours désactivée sur Pixel 8._ (4 s, no action), and nothing else moves.
- **Web:** _Installer l’app Android_ (`install_mobile`) instead of a phone-only way out, since a browser can never hold the only copy; _Se déconnecter_ in the top bar. Dark theme as drawn.
- **Android:** _Je n’ai plus ce téléphone_ opens a sheet with two ways: _Restaurer une sauvegarde_ (`settings_backup_restore`, _Un fichier .pocket et tes 12 mots._, [backup.md](backup.md)) and _Recommencer à zéro sur cet appareil_ (`restart_alt`, _Le budget de Pixel 8 ne viendra pas ici._). The second asks _Recommencer à zéro ?_ / _Ce téléphone devient celui de ton Pocket, avec un budget vide. Celui de Pixel 8 ne viendra pas ici, même s’il revient._ with the typed word _RECOMMENCER_; _Recommencer_ wakes once it matches, then this phone becomes the data home and setup starts.

### The old phone, back online

If the former data home comes back online after another phone started fresh, it learns it's no longer the home. A full screen in place of Home, read-only: `phonelink_erase`, _Cet appareil n’est plus celui de ton Pocket._ / _Tes données y restent tant que tu ne les supprimes pas._

- Actions, in this order: _Enregistrer une sauvegarde_ (primary: it can be restored), _Exporter mes données_ (tonal), _Garder les données de cet appareil_, _Supprimer les données de cet appareil_ (error-colored text; its dialog as above).
- Writes are blocked; it never merges into the new budget.
- _Garder les données de cet appareil_ turns sync on here and replaces the other budget, after _Garder les données de cet appareil ?_ / _La synchronisation sera activée ici. Le budget commencé sur Pixel 9 sera supprimé._ / _Annuler_, _Garder celles-ci_ (error-colored text): it names the phone whose budget goes.

## States

| State                              | What shows                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| **On, caught up**                  | _Chiffrée de bout en bout · à jour_.                                                           |
| **On, sending / offline / failed** | The meta's other segments; failed keeps Home's banner.                                         |
| **On, records it can't read**      | The status sheet's quarantine line.                                                            |
| **On, session expired**            | Home's banner _Reconnecte-toi pour synchroniser_ ([sign-in.md](sign-in.md)); the outbox waits. |
| **Off, the data home**             | _Ton budget est seulement sur ce téléphone._ and the backup tools.                             |
| **Off, another device**            | The data-home screen (a new device) or the "after" screen (a phone that had a copy).           |
| **Off, the old home back online**  | The read-only screen.                                                                          |
| **Offline**                        | Turning sync on or off and _Repartir de zéro_ say _Disponible en ligne_.                       |

## Interactions

| Target                                 | Gesture | Result                                                               |
| -------------------------------------- | ------- | -------------------------------------------------------------------- |
| Switch, off → on (data home)           | Tap     | The _Activer_ sheet.                                                 |
| Switch, on → off                       | Tap     | Step 1 (Android) or the dialog (web).                                |
| _Appareils_ / _Mots de récupération_   | Tap     | [devices.md](devices.md) / [recovery-phrase.md](recovery-phrase.md). |
| _Repartir de zéro_                     | Tap     | Its dialog.                                                          |
| Next-step card's _Ajouter un appareil_ | Tap     | The scanner.                                                         |
| _J’ai activé la synchronisation_       | Tap     | Re-checks; pairing, or the still-off snackbar.                       |
| _Je n’ai plus ce téléphone_            | Tap     | The two-way sheet.                                                   |

## Accessibility

- The switch row is one target, named _Synchroniser mes appareils_, its state and meta read with it (_Synchroniser mes appareils, activé, chiffrée de bout en bout, à jour._).
- The upload is a determinate progress named _Envoi chiffré de tes données_, announced at start and end, not at each percent.
- Steps: the progress component reads _Étape 2 sur 3_ before the title; the radio group is labelled by the step's title.
- The typed-word dialogs label their field with its instruction (_Écris RECOMMENCER pour confirmer_); the disabled button is announced as unavailable until the word matches.
- The data-home screen's path token is plain text, not a link (it goes nowhere on this device); the screen's title is its heading.

## Copy

From [09-content.md](../09-content.md): [Settings: Synchronisation, Appareils, Sécurité](../09-content.md#settings-synchronisation-appareils-sécurité), [Sync mode](../09-content.md#sync-mode-on-off-and-the-data-home), [Offline and sync](../09-content.md#offline-and-sync), [Confirmation dialogs](../09-content.md#confirmation-dialogs), [Snackbars](../09-content.md#snackbars-confirmations).
