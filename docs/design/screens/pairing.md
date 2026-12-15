# Adding a device (Ajouter un appareil)

**Answers:** how do I open my budget on this new browser or phone?

The WhatsApp Web shape ([design § 6.4](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#64-adding-a-device-pairing-by-qr-code)): the new device shows a code, a phone that already has the key scans it, asks, and adds it. The code carries a secret that never passes through the server. Without a phone, the 12 words do the same. With sync off there is nothing to add a device to: a new device shows the data-home screen instead ([sync.md](sync.md#the-data-home-screen)).

Design pass boards: [Adding a device](local-first/canvas/Pairing.dc.html), and the web unlock pages on [Appareils](local-first/canvas/Devices.dc.html). Lane: keys-ux.

Routes: web `/unlock` (a browser without the key: the code, the locked and revoked states; outside the app shell) and `/unlock/phrase`; Android, the new phone `/pair` and `/pair/phrase`, the approving phone `/pair/scan` (from _Appareils_). Development builds only: `pocket://dev/pair?payload=…` stands in for the camera in tests, never in a release build. The folders are keys-ux's; the paths below them are proposed here, and the lane updates this line if it names them otherwise.

## Entry points

- A new browser or phone signs in to a Pocket with sync on ([sign-in.md](sign-in.md)).
- _Réglages › Appareils › Ajouter un appareil_ on a phone (the approving side; the web can't scan).
- The web's locked and revoked pages (below), and the data-home screen once sync is turned on.
- _Ajouter cet appareil_ on Android's "key missing" screen ([backup.md](backup.md#store-present-key-missing)).

## The flow

```
New device                                  Phone with the key
──────────                                  ──────────────────
Ajoute cet appareil à ton Pocket
  code + Valable 5 minutes  ◄─── scan ───  Appareils › Ajouter un appareil
                                            (camera permission, first time)
Confirme sur ton téléphone…                 Ajouter « Firefox sur Mac » à ton Pocket ?
                                            ──Ajouter──► snackbar « Firefox sur Mac ajouté »
Récupération de tes données… 42 %
──► Home
```

## Web layout: a new browser

Outside the app shell, on the page background: the wordmark top left, the signed-in address masked top right (_m•••@gmail.com_).

```
┌──────────────────────────────────────────────────────────────────────┐
│ ⌓ pocket                                            m•••@gmail.com   │
│                                                                      │
│  Ajoute cet appareil à ton Pocket            ┌──────────────────┐    │ headlineMedium
│                                              │ ▀▄▀▄ ▀▀▄ ▄▀▀▄    │    │ the code on a
│  ① Ouvre Pocket sur ton téléphone.           │ ▄▀ ▀▄▀▄▀ ▀▄ ▀    │    │ white tile in
│  ② Va dans Réglages › Appareils ›            │ ▀▄▀▀▄ ▄▀▄▀ ▄▀    │    │ every theme
│     Ajouter un appareil.                     └──────────────────┘    │
│  ③ Scanne ce code.                            timer Valable 5 minutes │
│                                                                      │
│  [✓] Se souvenir de ce navigateur                                    │ checkbox, checked
│      Décoche-le sur un ordinateur partagé : il faudra ajouter ce     │ bodySmall, pencil
│      navigateur à chaque visite.                                     │
│  Je n’ai pas mon téléphone                                           │ text button
└──────────────────────────────────────────────────────────────────────┘
```

- The steps are a numbered list; _Réglages › Appareils › Ajouter un appareil_ reads as a path.
- The code always sits on a light tile, dark theme included, so a camera can read it ([Calls the owner approved](local-first/README.md#calls-the-owner-approved)); _Valable 5 minutes_ with `timer` under it.
- _Se souvenir de ce navigateur_ is checked by default: the key is kept in this browser. Unchecked, the key lives in memory only, and a reload shows the locked page. There is no other control for "don't remember".
- _Je n’ai pas mon téléphone_ opens _J’ai mes 12 mots_.
- Compact: one column, the code under the steps.

The code's states replace the tile in place, so nothing moves:

| State                 | In the tile's place                                                                                |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| **Valid**             | The code, _Valable 5 minutes_.                                                                     |
| **Expired**           | `timer_off`, _Ce code a expiré._, _Nouveau code_ (`refresh`) makes a new one.                      |
| **Scanned**           | `smartphone`, _Confirme sur ton téléphone…_                                                        |
| **Added: first sync** | The page body becomes _Récupération de tes données…_ with a determinate bar and _42 %_; then Home. |
| **Refused or failed** | Back to a new code; the phone says _L’ajout n’a pas abouti. Affiche un nouveau code et réessaie._  |

## Android layout: a new phone

The same page on a phone, dark theme on the board: title, the numbered steps (the first one _Ouvre Pocket sur ton autre téléphone._: the one in hand is the new one), the code on its white tile with _Valable 5 minutes_, and the text button _J’ai mes 12 mots_ (a phone has no "remember" choice: its key is kept in the Keystore). States as on the web.

## Android layout: the approving phone

```
┌──────────────────────────────────────────┐  ┌──────────────────────────────────────────┐
│  ←  Appareils                            │  │  ✕                                       │ dark camera view
│  ( ) Pixel 8              Cet appareil   │  │      Scanne le code de l’autre appareil  │
│  qr_code_scanner  Ajouter un appareil    │  │         ┌ ─ ─ ─ ─ ─ ─ ─ ┐                │ viewfinder
│                                          │  │                                          │
│                                          │  │         └ ─ ─ ─ ─ ─ ─ ─ ┘                │
└──────────────────────────────────────────┘  └──────────────────────────────────────────┘
```

- _Ajouter un appareil_ opens the camera permission screen the first time (`close`, `photo_camera`, _Pocket a besoin de l’appareil photo pour scanner le code._, _Autoriser_), then the scanner.
- A code read: the scanner closes and the dialog asks _Ajouter « Firefox sur Mac » à ton Pocket ?_ / _Il pourra lire et modifier ton budget. Tu pourras le retirer dans Appareils._ / _Annuler_, _Ajouter_ (focus on _Annuler_). The name is the new device's label.
- _Ajouter_: back on _Appareils_, the new row and the snackbar _Firefox sur Mac ajouté_.
- While a key rotation runs ([devices.md](devices.md#key-rotation)), _Ajouter un appareil_ waits for it to finish.

## J’ai mes 12 mots

On a new phone, a new browser, the web's locked page and the restore flow ([backup.md](backup.md)).

```
┌──────────────────────────────────────────┐
│  ←  J’ai mes 12 mots                     │
│  Avec ou sans accents. Les 4 premières   │
│  lettres suffisent.                      │
│  [1 abeil      ] [2 gratuit    ]         │ dense fields, numbered labels,
│  ⚠ « abeil » n’est pas dans la liste.    │ two columns on a phone
│  [3 lumière    ] [4 cactus     ]         │
│  [5 dormir     ] [6            ]         │
│  …                                       │
│  [11           ] [12           ]         │
│  [          Ouvrir mon budget         ]  │
└──────────────────────────────────────────┘
```

- Twelve numbered fields, read in order (row by row); a field completes its word from four letters and accepts missing accents.
- An unknown word: the field in error and _« abeil » n’est pas dans la liste._ under its row.
- _Ouvrir mon budget_ checks the words against the server's envelope. Wrong: _Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre._ as a neutral note above the button, fields kept. Right: the first sync, then Home.
- Web: the same in a 720px column, three fields a row.

## Web: unlocking a browser

A browser that has no key gets a page outside the app shell, with nothing of the budget on it: the wordmark, one icon, the words, the actions.

| State                                          | Icon       | Text                                                                                                                                       | Actions                                                                                          |
| ---------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| **Not remembered, after a reload** (`/unlock`) | `key_off`  | _Ce navigateur ne garde pas ta clé_ / _Tu as choisi de ne pas t’en souvenir. Ajoute-le à nouveau avec ton téléphone, ou tape tes 12 mots._ | _Scanner avec mon téléphone_ (`qr_code_2`, shows the code), _J’ai mes 12 mots_, _Se déconnecter_ |
| **Revoked from a phone**                       | `link_off` | _Ce navigateur a été retiré de ton Pocket._                                                                                                | _L’ajouter à nouveau_ (the code page), _Se déconnecter_                                          |

The web also locks itself after a long idle time when it isn't remembered (web-store's idle lock); it then shows the first state.

## States

| State                            | What shows                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Camera denied**                | _L’appareil photo est désactivé pour Pocket._ with _Ouvrir les réglages_ (the app's system settings).          |
| **Not a Pocket code**            | Over the camera view, a note: _Ce code n’est pas un code Pocket._; the scanner keeps looking.                  |
| **Expired or another account's** | On the phone, snackbar _L’ajout n’a pas abouti. Affiche un nouveau code et réessaie._                          |
| **Offline** (either side)        | _Disponible en ligne_ under _Ajouter un appareil_; the new device's page can't fetch a code and says the same. |

## Interactions

| Target                                           | Gesture | Result                                                               |
| ------------------------------------------------ | ------- | -------------------------------------------------------------------- |
| _Nouveau code_                                   | Tap     | A new code, 5 minutes.                                               |
| _Se souvenir de ce navigateur_                   | Tap     | Toggles where the key is kept, for this sign-in.                     |
| _Je n’ai pas mon téléphone_ / _J’ai mes 12 mots_ | Tap     | The 12-word entry.                                                   |
| _Ajouter un appareil_ (phone)                    | Tap     | Permission, then the scanner.                                        |
| _Ajouter_ (dialog)                               | Tap     | Wraps the key for the new device; snackbar; the other side moves on. |
| _Ouvrir mon budget_                              | Tap     | Checks the words; the first sync.                                    |

## Accessibility

- Scanning has an alternative everywhere: the 12 words (_Je n’ai pas mon téléphone_, _J’ai mes 12 mots_).
- The code is a decorative image to a screen reader: a text alternative would read out its secret. Its region is labelled by the title, and the steps say what to do with it.
- The code's state changes (expired, scanned, first sync) are announced politely; the first sync's bar is a determinate progress named _Récupération de tes données_.
- The 12 fields are labelled by their numbers (_Mot n° 1_ … _Mot n° 12_) in reading order; an error is announced with its field.
- The scanner announces its title on open; closing it returns focus to _Ajouter un appareil_.

## Copy

From [09-content.md](../09-content.md): [Keys](../09-content.md#keys-the-12-words-adding-a-device-unlocking), [Confirmation dialogs](../09-content.md#confirmation-dialogs), [Snackbars](../09-content.md#snackbars-confirmations).
