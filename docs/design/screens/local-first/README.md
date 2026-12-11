# Local-first: the new screens (design pass, approved)

Wave K's design pass of the [local-first phase](../../../superpowers/plans/2026-12-11-local-first.md), done on 11 December 2026 for the owner to approve before wave LC. New screens only: existing screens keep their layouts. Read with the [design](../../../superpowers/specs/2026-12-11-local-first-e2ee-design.md) (§6 keys, §8 sync modes) and the [copy deck](copy.md), which holds every new string (the boards use no other new text).

**Canvas:** [Pocket local-first: new screens](https://claude.ai/artifact/QmPU78mwzdQuyjTWQmRMhG) (private to the owner). Its sources are the files in [`canvas/`](canvas/) (`canvas.json` and one `.dc.html` per board, using the Pocket design system's `tokens.css` and `bundle.css`). Edit a board here and republish, or on the canvas and copy back.

At kick-off, Task K2 turns each board into a screen doc in the house format (`screens/sign-in.md`, `recovery-phrase.md`, `pairing.md`, `devices.md`, `sync.md`, `app-lock.md`, `backup.md`) and the copy deck into 09-content.

## Boards

| Board                                                       | Screens and states                                                                                                                                                                                                                                                                     | Platforms                      | Lane                                                                        |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------------- |
| [Sign-in and first run](canvas/SignIn.dc.html)              | `/connexion` (light), sign-up closed (allowlist), Android sign-in (light, dark); _Où garder ton budget ?_ (light, dark); the owner's migration: in progress, check passed, check failed with _Réessayer_                                                                               | both                           | web-auth, mobile-auth, keys-ux (first run), legacy-bridge (migration logic) |
| [The 12 words](canvas/Phrase.dc.html)                       | Home's priority banner (Android, web), phrase hidden and shown (setup variant with _Plus tard_, banner variant without), the printable kit (A4), the _Réglages_ status row, verify three words (right, wrong, empty), the snackbar                                                     | both                           | keys-ux                                                                     |
| [Adding a device](canvas/Pairing.dc.html)                   | Web new-device page with the QR and _Se souvenir de ce navigateur_, expired, waiting, first sync at 42 %; Android _Appareils_, camera permission, scanner (dark), confirm dialog; a new phone showing its QR; _J’ai mes 12 mots_ (Android, web)                                        | both                           | keys-ux                                                                     |
| [Appareils](canvas/Devices.dc.html)                         | Android list, row sheet, revoke dialog with _Il a été perdu ou volé_, rotation at 42 %, done (dark); web _Réglages_ section with its menu; web unlock and revoked pages                                                                                                                | both                           | keys-ux                                                                     |
| [Synchronisation](canvas/SyncSettings.dc.html)              | The section on and off, _Activer_ sheet, encrypted upload at 42 %, done, _Repartir de zéro_ with the typed field, status sheet with quarantine, the conflict note (dark), web section, the four status lines                                                                           | both                           | keys-ux (status), local-only (switch, on flow)                              |
| [Turning sync off](canvas/SyncOff.dc.html)                  | Step 1 (choose the home; home offline), step 2 (backup checked and unchecked), step 3; another phone after sync went off, with unsent changes, delete dialog (dark); the web dialog's three steps; the snackbar                                                                        | both                           | local-only                                                                  |
| [The data home](canvas/DataHome.dc.html)                    | Web and Android full-screen popup, _Je n’ai plus ce téléphone_ sheet, _Recommencer à zéro ?_ with RECOMMENCER, _Garder les données de cet appareil ?_, the old phone back online, store present but key missing; web dark with the still-off snackbar                                  | both                           | local-only, mobile-store (key missing)                                      |
| [App lock, backups, signing out](canvas/LockBackup.dc.html) | _Réglages_ with _Sécurité_ and _Mes données_; no screen lock set; _Compte Google_; lock screen with the system prompt (light, dark); the close's last step with _Sauvegarder maintenant_; save dialog and snackbar; restore, progress and errors; the four sign-out and delete dialogs | Android (web: sign-out dialog) | device-safety, mobile-auth                                                  |

## Calls the owner approved

Decided on the boards, each following an existing rule, and approved by the owner with the boards on 11 December:

- Home's phrase banner has no close icon: it stays until the words are checked (design §6.3).
- Errors are never red (principle 5): the migration's mismatch and sign-in errors are neutral notes with an `info` icon; only a word field in error uses the error color, as other fields do.
- A QR code always sits on a light tile, dark theme included, so cameras read it.
- The revoke checkbox and the RECOMMENCER field are dialogs drawn like AlertDialog but holding a control.
- _Retirer cet appareil_ is neutral in menus; only the dialog's _Retirer_ uses the error color.
- The web _Appareils_ has no _Ajouter un appareil_: a browser can't scan; a new device starts from the device being added.
- Turning sync off from the web starts with no phone preselected, so _Continuer_ waits for a choice.
- Synchronisation sits between _Rappels_ and _Mes données_ in _Réglages_; _Repartir de zéro_ is the page's last item.
- The Google "G" on the boards is drawn with Pocket's colors; the build uses Google's official asset.
