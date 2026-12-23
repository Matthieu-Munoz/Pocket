# Backups (Sauvegarde chiffrée)

[Motion decisions](../motion/coverage.md#interaction-safety.download.sauvegarder-maintenant) · [Play the reference](../motion-library.html#interaction-safety.download.sauvegarder-maintenant) · `pnpm motion:find safety`

**Answers:** with sync off, how do I keep my budget if I lose this phone?

With sync off, the data home is the only copy. The encrypted backup file (`pocket-2026-12-11.pocket`) holds the encrypted records and the recovery envelope; it opens on a new phone with the 12 words ([design § 8.6](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#86-at-rest-backups-and-the-app-lock)). Pocket offers it where it matters: in _Réglages_, on the close's last step, before anything that would erase the only copy. The plain export (_Exporter mes données_, JSON and CSV) stays as it is, and the screen says it's readable by anyone. Android only: the web is always synced (it saves a backup only in step 2 of turning sync off, [sync.md](sync.md#turning-sync-off)). That web file has the same format as Android's (`packages/shared/src/crypto/backup.ts`), so a phone restores either. The files the first web builds saved held the records in another shape; Android reads those too.

Design pass board: [App lock, backups, signing out](local-first/canvas/LockBackup.dc.html), and the key-missing screen on [The data home](local-first/canvas/DataHome.dc.html). Lanes: device-safety (backup, restore, the close's offer), mobile-store (the key-missing check).

Routes: Android `/restore`; saving has no route (the system's save dialog). The rows are in `/settings`.

## Entry points

**Saving:** _Réglages › Synchronisation › Sauvegarder maintenant_ (sync off); the close's last step; step 2 of turning sync off; the old phone's _Enregistrer une sauvegarde_ ([sync.md](sync.md#the-old-phone-back-online)); the sign-out dialog on the data home ([settings.md](settings.md#compte-google)).

**Restoring:** _Réglages › Synchronisation › Restaurer une sauvegarde_; the data-home sheet's _Restaurer une sauvegarde_ ([sync.md](sync.md#the-data-home-screen)); the key-missing screen (below).

## Saving

1. No 12 words yet: _Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord._, then the words' screen ([recovery-phrase.md](recovery-phrase.md)); once noted, back where the save began and on to step 2 (from Réglages or Home's banner, the words land on Home as before).
2. Android's own save dialog (Storage Access Framework, opening on _Téléchargements_), the name filled in: `pocket-2026-12-11.pocket`. System UI, not Pocket's.
3. Saved: the snackbar _Sauvegarde enregistrée_; _Réglages_ reads _Dernière : le 11 déc._ Cancelling the dialog saves nothing and shows nothing.

**The close's last step, sync off** ([month-close.md](month-close.md)): an outlined block above _Clôturer novembre_, `save` _Dernière sauvegarde : il y a 34 jours._ with the text button _Sauvegarder maintenant_. The snackbar shows on the close.

```
│  Que faire des 126,40 € ?                │
│  ( ) Garder pour décembre                │
│  (●) Mettre dans une poche               │
│  ╭──────────────────────────────────────╮│ outlined block
│  │ save  Dernière sauvegarde : il y a   ││
│  │       34 jours.                      ││
│  │       Sauvegarder maintenant         ││ text button
│  ╰──────────────────────────────────────╯│
│  [          Clôturer novembre         ]  │
```

**The plain export** in _Mes données_ keeps _Exporter en CSV_ and _Exporter en JSON_, with a line under them, `visibility` _Ce fichier est lisible par qui l’ouvre._

## Restoring

```
┌──────────────────────────────────────────┐
│  ✕  Restaurer une sauvegarde             │
│                                          │
│  ✓ Choisis le fichier .pocket            │ step 1, done: check_circle
│    draft  pocket-2026-12-11.pocket       │ the file chosen
│  ② J’ai mes 12 mots                      │ step 2
│    Avec ou sans accents. Les 4 premières │
│    lettres suffisent.                    │
│    [1 abeille  ] [2 bambou   ] …         │ the 12-word fields (pairing.md)
│    [7 girafe   ] [8 mar      ] …         │
│  [             Restaurer              ]  │ primary
└──────────────────────────────────────────┘
```

- Step 1 opens Android's document picker; the chosen file shows under the step with `draft`.
- Step 2 reuses the 12-word entry ([pairing.md](pairing.md#jai-mes-12-mots)).
- _Restaurer_: _Restauration… 42 %_ with a determinate bar, then Home with the backup's budget.
- The phone takes the account's sync mode: with sync off this phone becomes the Pocket's data home (`POST pocket/home`, before anything is saved here; the old phone learns it at its next contact) and the Pocket stays on it; with sync on it syncs as before, and the changes a store moved aside still held go up once.
- Words changed since the backup: the old words still open it, and its records are sealed again under this phone's current key as they come in (the store reads only its own epoch). A phone that keeps this Pocket's key opens with that key, never the file's older one.
- The file holds every record, deletions included, and the rows this phone keeps aside unread (the quarantine) as they are: they come back aside, counted in the sync status. A list of those rows that doesn't match their count makes no file rather than one without them.

## Store present, key missing

Checked at launch ([design § 8.6](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#86-at-rest-backups-and-the-app-lock)): after a phone transfer that copied the store but not its Keystore key, the store is deleted first, so the screen never shows a budget it can't read. A full screen, `key_off`: _La clé de ton budget n’est plus sur ce téléphone._ / _Ça arrive après un transfert de téléphone. Retrouve ton budget avec un autre appareil ou tes 12 mots._, then _Ajouter cet appareil_ ([pairing.md](pairing.md)), _J’ai mes 12 mots_, _Restaurer une sauvegarde_.

## States

| State                         | What shows                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Never saved**               | _Sauvegarde chiffrée_ · _Jamais_; on the close: _Aucune sauvegarde pour l’instant._ with _Sauvegarder maintenant_.    |
| **Saved**                     | _Dernière : le 1er déc._; on the close: _Dernière sauvegarde : il y a 34 jours._ (_aujourd’hui_, _hier_)              |
| **Not a backup**              | Under step 1, the file in error: `error` _Ce fichier n’est pas une sauvegarde Pocket._ (a plain export, say).         |
| **Wrong words for this file** | Under the fields: _Ces mots n’ouvrent pas cette sauvegarde._ (old words still open backups made before they changed). |
| **Restoring**                 | _Restauration… 42 %_; nothing to tap: no `close`, and back (the key or the gesture) does nothing until it is done.    |
| **Sync on**                   | No backup rows: every device is a copy. The close shows no backup block.                                              |

## Interactions

| Target                       | Gesture | Result                                           |
| ---------------------------- | ------- | ------------------------------------------------ |
| _Sauvegarder maintenant_     | Tap     | The words first if needed, then the save dialog. |
| _Restaurer une sauvegarde_   | Tap     | `/restore`.                                      |
| _Choisis le fichier .pocket_ | Tap     | The document picker.                             |
| _Restaurer_                  | Tap     | Opens the file with the words; the restore.      |
| `close` (restore)            | Tap     | Back, nothing changed.                           |

## Accessibility

- The restore's steps are a numbered list; the done step is announced as done, with the file's name.
- _Restauration_ is a determinate progress, announced at start and end.
- Errors are announced with their step or field.

## Copy

From [09-content.md](../09-content.md): [Backups](../09-content.md#backups), [Keys](../09-content.md#keys-the-12-words-adding-a-device-unlocking) (the 12-word entry and the key-missing screen), [Month close](../09-content.md#month-close), [Settings: Synchronisation, Appareils, Sécurité](../09-content.md#settings-synchronisation-appareils-sécurité). System UI (not Pocket copy): the save dialog's _Téléchargements_, _Enregistrer_, _Nom du fichier_.
