# Devices (Appareils)

[Motion decisions](../motion/coverage.md#interaction-devices.detail.open-appareils-or-device-settings) · [Play the reference](../motion-library.html#interaction-devices.detail.open-appareils-or-device-settings) · `pnpm motion:find devices`

**Answers:** which devices can open my budget, and how do I remove one?

Every phone and browser that holds the key is listed, with when it was last seen. A device is removed (_Retirer cet appareil_) from another one; when it was lost or stolen, Pocket also changes the budget's key so it can read nothing new ([design § 6.6](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#66-revoking-a-device-and-rotating-the-key)). Only with sync on: with sync off there is one device.

Design pass board: [Appareils](local-first/canvas/Devices.dc.html). Lane: keys-ux.

Routes: Android `/devices`, pushed from _Réglages › Synchronisation › Appareils_; web, the _Appareils_ section of `/settings` (`/settings#appareils`), after _Synchronisation_ ([settings.md](settings.md)); the web's old `/devices` redirects there.

## Entry points

- Android: _Réglages › Synchronisation › Appareils_ (the row's value is the count, _3_).
- Web: _Réglages_, scrolled to _Appareils_.
- After _Ajouter_ in the pairing dialog ([pairing.md](pairing.md)): back here with the new row.

## Android layout

```
┌──────────────────────────────────────────┐
│  ←  Appareils                            │ small top app bar
│                                          │
│  (●) Pixel 8                             │ this device: tonal avatar
│      Cet appareil                        │
│  ( ) Firefox sur Mac                     │ laptop_mac
│      Vu aujourd’hui                      │
│  ( ) Pixel 6                             │ phone_android
│      Vu le 3 nov.                        │
│  qr_code_scanner  Ajouter un appareil    │ action row, primary
└──────────────────────────────────────────┘
```

- Two-line list rows ([Lists](../components/system-components.md#lists)): an avatar with the device's kind (`phone_android`, `laptop_mac`), the label, the meta. This device first, with the tonal avatar and _Cet appareil_; the others by last seen: _Vu aujourd’hui_, _Vu hier_, _Vu il y a 2 jours_, then _Vu le 3 nov._
- No chevrons (Lists rule): a tap opens the row's sheet.
- _Ajouter un appareil_ opens the scanner ([pairing.md](pairing.md#android-layout-the-approving-phone)).

**Row sheet** ([Bottom sheets](../components/system-components.md#bottom-sheets)), titled with the device's name and its meta: _Renommer_ (`edit`), _Retirer cet appareil_ (`phonelink_erase`). Both neutral: _Retirer cet appareil_ opens a dialog, which holds the one error-colored button. On this device the sheet has _Renommer_ only: signing out is how it leaves ([settings.md](settings.md#compte-google)).

**Rename:** a dialog with the field _Nom de l’appareil_, _Enregistrer_ and _Annuler_. The label is part of the encrypted roster, so every device sees the new name. On the web, Enter saves; a name left empty says _Il manque le nom_. Offline or refused, the dialog stays with the name typed and says why under it.

**Revoke dialog:**

```
╭──────────────────────────────────────╮
│ Retirer « Pixel 6 » ?                │
│ Il ne pourra plus rien recevoir ni   │
│ envoyer. Ce qu’il affiche déjà y     │
│ reste.                               │
│ [ ] Il a été perdu ou volé           │ checkbox, unchecked by default
│     Pocket change alors la clé de ton│ bodySmall, pencil
│     budget, pour que l’appareil      │
│     retiré ne puisse plus rien lire  │
│     de nouveau.                      │
│                 Annuler    Retirer   │ Retirer in error color text
╰──────────────────────────────────────╯
```

A basic dialog holding one Pocket checkbox, styled like AlertDialog ([Dialogs](../components/system-components.md#dialogs)). Focus starts on _Annuler_.

### Key rotation

With _Il a été perdu ou volé_ checked, _Retirer_ removes the device and changes the key:

- The device leaves the list at once.
- Above the list, `key` _Nouvelle clé : rechiffrement de ton budget… 42 %_ with a linear progress: re-encrypting a few MB is not a blocking screen. Everything else stays usable; _Ajouter un appareil_ waits for it.
- It resumes if the app is closed, from where it stopped.
- Done: the snackbar _Pixel 6 retiré, nouvelle clé en place_, no action (a removal can't be undone: the dialog was the safety net). Without the checkbox: _Pixel 6 retiré_.

## Web layout

The _Appareils_ section of the _Réglages_ page, after _Synchronisation_, in the page's two-column rows: each device with its avatar, label and meta (two devices of one name add the day each was added, _Vu aujourd’hui · ajouté le 12 déc._, this one included, so the one to remove can be told; Phase 7, G-18; the same on Android), and on the others an icon button `more_vert` (_Plus d’actions pour Pixel 8_) opening a menu with _Renommer_ and _Retirer cet appareil_ (this browser: _Renommer_ only). The same revoke dialog, centred. No _Ajouter un appareil_: a browser can't scan, so a new device is approved from a phone. The rotation's progress shows above the section's list.

## States

| State                            | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **One device**                   | This device only, then _Ajouter un appareil_ (Android). After turning sync on, the next-step card in _Synchronisation_ points here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Rotation running**             | The progress row above the list; _Ajouter un appareil_ disabled until it ends.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Offline**                      | The list from the last sync, kept on the phone with the budget (the web, opened offline with none read yet: _Disponible en ligne_). In the revoke dialog, the checkbox is disabled with _Disponible en ligne_ (a rotation needs the server). _Ajouter un appareil_ says _Disponible en ligne_.                                                                                                                                                                                                                                                                                                                                                                        |
| **This browser revoked**         | _Ce navigateur a été retiré de ton Pocket._ ([pairing.md](pairing.md#web-unlocking-a-browser)), at `/unlock?etat=retire`. As built, nothing sends the browser there: its next contact gets a plain 401, as an expired session does (see the phone's row).                                                                                                                                                                                                                                                                                                                                                                          |
| **This phone revoked** (Android) | `/revoked` (wave LD fixes): _Ce téléphone a été retiré de ton Pocket._ (approved 14 December) with the web's actions, _L’ajouter à nouveau_ (sign in again; the first run then pairs the phone) and _Se déconnecter_ (Réglages' sign-out dialog). Nothing reaches it yet: the server deletes a revoked device's sessions, so the phone, like the web, gets a plain 401 and reads it as an expired session ([sign-in.md](sign-in.md#states): Home's _Reconnecte-toi pour synchroniser_), keeping its local copy and sending nothing. Telling them apart needs the server to answer a revoked device's requests with their own code. |
| **Sync off**                     | No _Appareils_ row or section.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## Interactions

| Target                          | Gesture | Result                                       |
| ------------------------------- | ------- | -------------------------------------------- |
| A device row (Android)          | Tap     | Its sheet.                                   |
| `more_vert` on a row (web)      | Click   | Its menu.                                    |
| _Renommer_                      | Tap     | The rename dialog.                           |
| _Retirer cet appareil_          | Tap     | The revoke dialog.                           |
| _Retirer_ (dialog)              | Tap     | Removes it; with the checkbox, the rotation. |
| _Ajouter un appareil_ (Android) | Tap     | The scanner.                                 |

## Accessibility

- Each row reads its label then its meta: _Pixel 6, vu le 3 novembre._ This device: _Pixel 8, cet appareil._
- The web menu button is named _Plus d’actions pour [appareil]_.
- The rotation's progress is named _Nouvelle clé_ with its value; its end is announced through the snackbar.
- The dialog's checkbox and its help are one label and description pair.

## Copy

From [09-content.md](../09-content.md): [Settings: Synchronisation, Appareils, Sécurité](../09-content.md#settings-synchronisation-appareils-sécurité), [Confirmation dialogs](../09-content.md#confirmation-dialogs), [Snackbars](../09-content.md#snackbars-confirmations).
