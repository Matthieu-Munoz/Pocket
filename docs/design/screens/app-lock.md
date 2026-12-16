# App lock (Verrouiller Pocket)

[Motion decisions](../motion/coverage.md#interaction-safety.unlock.verrouiller-pocket) · [Play the reference](../motion-library.html#interaction-safety.unlock.verrouiller-pocket) · `pnpm motion:find safety`

**Answers:** can someone holding my unlocked phone read my budget?

An option, off by default, in its own _Sécurité_ section ([design § 8.6](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#86-at-rest-backups-and-the-app-lock)). On, Pocket asks for the fingerprint or the phone's screen lock at launch and after 5 minutes away, the quick-add shortcut included. It gates the screens, not the key: a new fingerprint never loses data. Android only; the web has no lock of its own (a browser that isn't remembered locks itself, [pairing.md](pairing.md#web-unlocking-a-browser)).

Design pass board: [App lock, backups, signing out](local-first/canvas/LockBackup.dc.html). Lane: device-safety.

Routes: none for the lock screen: on Android it is an overlay above the whole app (over whatever was open, the splash and the quick-add keypad included), in a window of its own so it also covers the sheets and dialogs open in theirs, not a pushed `/lock` route, which a launch redirect could replace and which would leave the screen under it mounted on back. The switch is in `/settings`.

## Entry points

- _Réglages › Sécurité › Verrouiller Pocket_ turns it on or off, after the system prompt.
- The lock screen shows at launch (the quick-add shortcut's cold start too) and when Pocket comes back after 5 minutes in the background.

## Android layout

**The setting:**

```
│  Sécurité                                │ section, between Synchronisation and Mes données
│  ┌──────────────────────────────────────┐│
│  │ Verrouiller Pocket              [●]  ││ switch row
│  │ Empreinte ou code du téléphone, à    ││
│  │ l’ouverture et après 5 minutes sans  ││
│  │ Pocket.                              ││
│  └──────────────────────────────────────┘│
```

**The lock screen:**

```
┌──────────────────────────────────────────┐
│           (brand surface)                │
│              ╭─────────╮                 │ the pocket, lock inside
│              │  lock   │                 │
│              ╰─────────╯                 │
│          Pocket est verrouillé           │ titleLarge, onBrand
│        fingerprint  Déverrouiller        │ text button, onBrand (never a pill on the blue)
└──────────────────────────────────────────┘
```

- Locked, Pocket shows only the brand surface and its pocket; nothing of the budget, in either theme.
- The system's BiometricPrompt opens over it at once, titled _Déverrouiller Pocket_ (its _Annuler_ is the system's): at launch as soon as Pocket is in front, after 5 minutes away, and again when Pocket comes back to a lock screen whose prompt the system cancelled because the person left. Cancelled by the person (_Annuler_, the prompt's or the phone's PIN screen's), the lock screen stays; _Déverrouiller_ opens the prompt again.
- The prompt accepts the fingerprint or the phone's PIN, pattern or password.

**Changing the switch** opens the same system prompt first, both ways: titled _Verrouiller Pocket_ to turn it on, _Ne plus verrouiller Pocket_ to turn it off. The switch moves only on a success; a cancel or a failure leaves it as it was, with no message. A second tap while the prompt is open does nothing. The prompt's own trip away (the phone's PIN screen) locks nothing. Left for 5 minutes or more with the prompt open, then cancelled, Pocket locks.

## States

| State                           | What shows                                                                                                                                                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Off** (default)               | The switch off; no lock.                                                                                                                                                                                                                                                   |
| **On**                          | The lock at launch and after 5 minutes away.                                                                                                                                                                                                                               |
| **No screen lock on the phone** | A row above the switch, as the notifications' permission row: `info` _Ajoute d’abord un verrouillage d’écran à ton téléphone._ with _Ouvrir les réglages_ (the system's security settings). Off, the switch is disabled; still on, it can be turned off, without a prompt. |
| **Locked**                      | The lock screen; the app switcher shows nothing of the budget (`FLAG_SECURE` while locked, and from the moment Pocket goes to the background with the lock on, when Android takes the recents thumbnail; cleared when it comes back within 5 minutes).                     |

## Interactions

| Target                  | Gesture | Result                                                |
| ----------------------- | ------- | ----------------------------------------------------- |
| _Verrouiller Pocket_    | Tap     | The system prompt; on success, on or off.             |
| _Ouvrir les réglages_   | Tap     | Android's security settings; back, the row re-checks. |
| _Déverrouiller_         | Tap     | The system prompt.                                    |
| Back on the lock screen | Gesture | Leaves Pocket (to the launcher).                      |

## Accessibility

- The switch row is one target: _Verrouiller Pocket, désactivé, empreinte ou code du téléphone, à l’ouverture et après 5 minutes sans Pocket._
- The lock screen's title is announced on show; _Déverrouiller_ is the only focus stop. The system prompt brings its own accessibility.
- Disabled switch: its reason is the row above it, read first.

## Copy

From [09-content.md](../09-content.md): [Settings: Synchronisation, Appareils, Sécurité](../09-content.md#settings-synchronisation-appareils-sécurité). System UI (not Pocket copy): the BiometricPrompt's _Annuler_.
