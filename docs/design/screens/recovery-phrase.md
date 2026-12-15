# The 12 words (Mots de récupération)

**Answers:** how do I get my budget back if I lose every device?

The data key exists only on the owner's devices and in an envelope that the 12 words open ([design § 6.3, § 6.5](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#63-the-first-device)). Nobody can recover the budget without them, Pocket included, so the screen says it plainly and asks for three words back. Saving them never blocks anything: Home asks with its first banner until they're checked.

Design pass board: [The 12 words](local-first/canvas/Phrase.dc.html). Lane: keys-ux.

Routes: Android `/phrase`, `/phrase/verify`; web `/phrase`, `/phrase/verify`, `/phrase/kit` (the printable kit). The folders are keys-ux's; the paths below them are proposed here, and the lane updates this line if it names them otherwise.

## Entry points

| From                                                                                        | Variant                                                                                                       |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Android first run, sync on, after _Continuer_ ([sign-in.md](sign-in.md))                    | With _Plus tard_, which goes on to _Premiers pas_                                                             |
| Home's banner _Note tes 12 mots de récupération_ / _Les noter_ ([home.md](home.md#banners)) | No _Plus tard_ (back is the way out)                                                                          |
| _Réglages › Synchronisation › Mots de récupération_ ([sync.md](sync.md))                    | No _Plus tard_                                                                                                |
| The owner's migration, after _Continuer_                                                    | No _Plus tard_: the migration checks them on the spot                                                         |
| Turning sync on without words, or the first backup with sync off ([backup.md](backup.md))   | No _Plus tard_; the first backup says why first: _Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord._ |
| _Changer mes mots de récupération_, after its dialog                                        | New words; no _Plus tard_                                                                                     |

## Android layout

Hidden first, every time it opens: it may be opened in public.

```
┌──────────────────────────────────────────┐   ┌──────────────────────────────────────────┐
│  ←                                       │   │  ←                                       │
│  Tes 12 mots de récupération             │   │  Tes 12 mots de récupération             │ headlineSmall
│  Écris-les sur papier, dans l’ordre.     │   │  Écris-les sur papier, dans l’ordre. …   │ bodyLarge
│  Avec ton compte Google, ils ouvrent ton │   │                                          │
│  budget sur un nouvel appareil.          │   │  ┌──────────┬──────────┬──────────┐      │ 3 × 4 grid,
│                                          │   │  │1 abeille │2 gratuit │3 lumière │      │ read row by row
│  ╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╮ │   │  │4 cactus  │5 dormir  │6 épine   │      │
│  ┊      visibility_off                ┊ │   │  │7 horloge │8 lanterne│9 opaque  │      │
│  ┊      Personne ne regarde ?         ┊ │   │  │10 rivière│11 sabot  │12 vortex │      │
│  ┊      [ ◉ Afficher les mots ]       ┊ │   │  └──────────┴──────────┴──────────┘      │
│  ╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄╯ │   │                                          │
│  ╭──────────────────────────────────────╮│   │  ╭──────────────────────────────────────╮│
│  │ shield  Sans ces mots, personne ne   ││   │  │ shield  Sans ces mots, personne ne   ││ outlined note,
│  │ pourra récupérer tes données, même   ││   │  │ pourra récupérer tes données, même   ││ always visible
│  │ pas nous.                            ││   │  │ pas nous.                            ││
│  ╰──────────────────────────────────────╯│   │  ╰──────────────────────────────────────╯│
│  Pas de capture d’écran ni de note dans  │   │  Pas de capture d’écran ni de note dans  │ bodySmall, pencil
│  le téléphone : si tu le perds, tu perds │   │  le téléphone : …                        │
│  aussi les mots.                         │   │                                          │
│  [ print  Imprimer le kit de récupération]│   │  [ print  Imprimer le kit de récupération]│ secondary
│  [          Je les ai notés           ]  │   │  Plus tard        [  Je les ai notés  ]  │ setup variant: Plus tard
└──────────────────────────────────────────┘   └──────────────────────────────────────────┘
```

- The words are a numbered 3 × 4 grid, read row by row: each cell holds its number in pencil and its word in ink, large and wide-set.
- The warning is an outlined note with `shield`, prominent without red, visible in both states.
- _Je les ai notés_ (primary) opens the verify step. _Imprimer le kit de récupération_ (secondary, `print`) opens the kit. _Plus tard_ (text button, setup only) goes to _Premiers pas_; the banner then waits on Home.

## Web layout

Reading page, 720px, in the app shell, 16px from the window's edges at compact width: the same column, the grid in four columns of three when the page is wide enough to keep the order readable row by row (1 2 3 4 / 5 6 7 8 / 9 10 11 12), three columns otherwise. The buttons sit in a row at the end, primary last.

## Verify three words

```
┌──────────────────────────────────────────┐
│  ←  Vérifions trois mots                 │
│  Avec ou sans accents. Les 4 premières   │ bodyMedium, pencil
│  lettres suffisent.                      │
│  Mot n° 3                                │
│  [ lumière                         ✓ ]   │ right: check
│  Mot n° 7                                │
│  [ lanterne                        ⚠ ]   │ wrong: error icon and color
│  Ce n’est pas le mot n° 7.               │
│  Mot n° 11                               │
│  [                                   ]   │ empty
│                                          │
│  Revoir les mots          [ Vérifier ]   │
└──────────────────────────────────────────┘
```

- Three positions, picked at random, in ascending order. A word is accepted without accents and from its first four letters (the French list's words are unique on four letters); a field completes the word once four letters match.
- _Vérifier_ stays enabled ([The save button](../patterns.md#the-save-button)): it checks the three and marks each field. Only a word field in error uses the error color, as other fields do.
- _Revoir les mots_ goes back to the words, hidden again.
- All three right: back to Home (or on to _Premiers pas_ in setup) with the snackbar _Mots de récupération vérifiés_; the banner leaves and _Réglages_ reads _Vérifiés_.

## The recovery kit

A plain A4 page, printed in black on white whatever the theme: the wordmark, _Kit de récupération Pocket_, _Compte Google_ with the address masked after its first letter (_m•••@gmail.com_), _Créé le 11 décembre 2026_, _Tes 12 mots_ in large wide-set boxes (so a 3 and an 8, or an é and an e, can't be confused), the how-to (_Pour retrouver ton budget : installe Pocket, connecte-toi avec ce compte Google, puis choisis « J’ai mes 12 mots »._) and, with `shield`, the care line.

- Web: `/phrase/kit` opens the browser's print dialog.
- Android: the same page goes to Android's print dialog, which prints it or saves it as a PDF.
- Printing the kit counts as noting the words: the banner leaves and the status reads _Vérifiés_.

## States

| State                        | What shows                                                                                                                                                                                                                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hidden**                   | The grid's place holds a dashed panel with `visibility_off`, _Personne ne regarde ?_ and _Afficher les mots_ (`visibility`). The warning, hint and buttons are already there.                                                                                                                                                      |
| **Shown**                    | The grid.                                                                                                                                                                                                                                                                                                                          |
| **Setup variant**            | _Plus tard_ before _Je les ai notés_.                                                                                                                                                                                                                                                                                              |
| **Not noted yet**            | Home's banner (first, no close); _Réglages_ row _Mots de récupération_ · _Pas encore notés_, in ink at weight 500, not a warning color.                                                                                                                                                                                            |
| **Checked**                  | No banner; the row reads _Vérifiés_ in the usual meta color.                                                                                                                                                                                                                                                                       |
| **Changing them**            | _Changer mes mots de récupération_ asks _Changer tes 12 mots ?_ / _Les anciens n’ouvriront plus ton budget. Ils ouvrent encore les sauvegardes faites avant aujourd’hui._ / _Changer_, _Annuler_; then the new words, hidden first, and the verify step. Offline: _Disponible en ligne_ (the envelope is rewrapped on the server). |
| **Sync off, no words yet**   | No banner and no row: the words are made the first time sync is turned on or a backup is saved.                                                                                                                                                                                                                                    |
| **No words on this browser** | `/phrase`, its verify step and the kit have nothing to show: once the budget is open and the browser still holds no words, they give way to _Réglages_ (Phase 7, G-1). No row leads there then.                                                                                                                                    |

## Interactions

| Target                            | Gesture | Result                                           |
| --------------------------------- | ------- | ------------------------------------------------ |
| _Afficher les mots_               | Tap     | Shows the grid.                                  |
| _Je les ai notés_                 | Tap     | Verify step.                                     |
| _Imprimer le kit de récupération_ | Tap     | The kit in the print dialog.                     |
| _Plus tard_ (setup)               | Tap     | _Premiers pas_; the banner waits on Home.        |
| _Vérifier_                        | Tap     | Checks the three words.                          |
| _Revoir les mots_                 | Tap     | Back to the words, hidden.                       |
| Back                              | Gesture | Where it came from; nothing is saved as checked. |

## Accessibility

- The grid is a group labelled _Tes 12 mots_; each cell is read with its number, _Mot n° 1, abeille_, in reading order (row by row), so a screen reader gives the words in order.
- The hidden panel's button is the first focus stop after the intro; showing the words moves focus to the grid.
- Verify: each field is labelled _Mot n° [n]_; an error is announced with its field (_Ce n’est pas le mot n° 7._). The hint is the fields' description.
- At 200 % text the grid drops to two columns, still read in order; it never truncates a word.

## Copy

From [09-content.md](../09-content.md): [Keys](../09-content.md#keys-the-12-words-adding-a-device-unlocking), [Home banners](../09-content.md#home-banners), [Confirmation dialogs](../09-content.md#confirmation-dialogs).
