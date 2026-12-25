# The 12 words (Mots de récupération)

[Motion decisions](../motion/coverage.md#interaction-recovery.banner.use-the-reminder-on-home) · [Play the reference](../motion-library.html#interaction-recovery.banner.use-the-reminder-on-home) · `pnpm motion:find recovery`

**Answers:** how do I get my budget back if I lose every device?

The data key exists only on the owner's devices and in an envelope that the 12 words open ([design § 6.3, § 6.5](../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#63-the-first-device)). Nobody can recover the budget without them, Pocket included, so the screen says it plainly. One screen, no check: the words are visible at once, then _C’est noté_ (the owner, 15 December 2026, [owner round 3 § 1](../../superpowers/specs/2026-12-15-owner-round-3-design.md#1-the-12-words)). A copying mistake is no longer caught; the words stay readable in _Réglages_ on the phone or browser that keeps them. Saving them never blocks anything: Home asks with its first banner until they're noted.

Design pass board: [The 12 words](local-first/canvas/Phrase.dc.html) (its hidden state and its three-word check are gone). Lane: keys-ux.

Routes: Android `/phrase`; web `/phrase`, `/phrase/kit` (the printable kit), `/phrase/new` and `/phrase/new/kit` (the same two for new words). `/phrase/verify`, the old check, redirects to `/phrase` on both apps.

## Entry points

| From                                                                                      | Variant                                                                                                                                            |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android first run, sync on, after _Continuer_ ([sign-in.md](sign-in.md))                  | With _Plus tard_, which goes on to _Premiers pas_                                                                                                  |
| Home's slip _Note tes 12 mots_ / _Les noter_ ([home.md](home.md#what-waits))              | No _Plus tard_ (back is the way out)                                                                                                               |
| _Réglages › Synchronisation › Mots de récupération_ ([sync.md](sync.md))                  | No _Plus tard_                                                                                                                                     |
| The owner's migration, after _Continuer_                                                  | With _Plus tard_, as the first run                                                                                                                 |
| Turning sync on without words, or the first backup with sync off ([backup.md](backup.md)) | Turning sync on: with _Plus tard_. The backup: no _Plus tard_, and it says why first: _Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord._ |
| _Changer mes mots de récupération_, after its dialog                                      | New words; no _Plus tard_                                                                                                                          |

## Android layout

The words are visible every time it opens.

```
┌──────────────────────────────────────────┐   ┌──────────────────────────────────────────┐
│  ←  Mots de récupération                 │   │                                          │ first run: no bar
│  Tes 12 mots de récupération             │   │  Tes 12 mots de récupération             │ headlineSmall
│  Écris-les sur papier, dans l’ordre. Ils │   │  Écris-les sur papier, dans l’ordre. …   │ bodyLarge
│  rouvrent ton budget si tu perds ton     │   │                                          │
│  téléphone.                              │   │  ┌──────────────────┬──────────────────┐ │
│  ┌──────────────────┬──────────────────┐ │   │  │ 1  abeille       │ 7  horloge       │ │ two columns,
│  │ 1  abeille       │ 7  horloge       │ │   │  │ 2  gratuit       │ 8  lanterne      │ │ 1–6 then 7–12
│  │ …                │ …                │ │   │  │ …                │ …                │ │
│  │ 6  épine         │ 12 vortex        │ │   │  │ 6  épine         │ 12 vortex        │ │
│  └──────────────────┴──────────────────┘ │   │  └──────────────────┴──────────────────┘ │
│  Sans ces mots, personne ne pourra       │   │  Sans ces mots, personne ne pourra …     │ always visible
│  récupérer tes données, même pas nous.   │   │                                          │
│  Pas de capture d’écran ni de note dans  │   │  Pas de capture d’écran ni de note …     │ bodySmall, pencil
│  le téléphone : …                        │   │                                          │
│  [ print  Imprimer le kit de récupération]│   │  [ print  Imprimer le kit de récupération]│ secondary
├──────────────────────────────────────────┤   ├──────────────────────────────────────────┤
│  [              C’est noté             ] │   │  Plus tard   [        C’est noté       ] │ pinned; first run: Plus tard
└──────────────────────────────────────────┘   └──────────────────────────────────────────┘
```

- The words are a numbered grid of two columns, 1–6 then 7–12, read down each column: each cell holds its number in pencil and its word in ink.
- The warning sits right under the words, prominent without red (an outlined note on the web).
- _C’est noté_ (primary, in the pinned bar, so the words are always above it) notes the words and goes on; nothing is asked back. _Imprimer le kit de récupération_ (secondary, `print`) opens the kit. _Plus tard_ (text button, first run only) is beside _C’est noté_, under it from 130 % text; it goes to _Premiers pas_, and the banner then waits on Home.

## Web layout

Reading page, 720px, in the app shell, 16px from the window's edges at compact width: the same column, the grid in four columns of three when the page is wide enough to keep the order readable row by row (1 2 3 4 / 5 6 7 8 / 9 10 11 12), three columns otherwise. The buttons sit in a row at the end, primary last.

## The recovery kit

A plain A4 page, printed in black on white whatever the theme: the wordmark, _Kit de récupération Pocket_, _Compte Google_ with the address masked after its first letter (_m•••@gmail.com_), _Créé le 11 décembre 2026_, _Tes 12 mots_ in large wide-set boxes (so a 3 and an 8, or an é and an e, can't be confused), the how-to (_Pour retrouver ton budget : installe Pocket, connecte-toi avec ce compte Google, puis choisis « J’ai mes 12 mots »._) and, with `shield`, the care line.

- Web: `/phrase/kit` opens the browser's print dialog.
- Android: the same page goes to Android's print dialog, which prints it or saves it as a PDF.
- Printing the kit of words in use counts as noting them: the slip leaves and the status reads _Notés_. Printing new words' kit doesn't put them in place of the old ones: only _C’est noté_ does, and the kit page says so on screen, never on paper, and leads back to it (web; 09-content § Keys, proposed).

## States

| State                        | What shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Shown**                    | The grid, at once. While the words are read, its place holds a skeleton (web) and _C’est noté_ waits.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **First run**                | _Plus tard_ beside _C’est noté_, no top bar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Not noted yet**            | Home's slip (first, never put off); _Réglages_ row _Mots de récupération_ · _Pas encore notés_, in ink at weight 500, not a warning color.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Noted**                    | No slip; the row reads _Notés_ in the usual meta color and opens the words again, the same screen.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Can’t be marked noted**    | The screen goes on all the same; Home's slip stays and asks again. From _Sauvegarder maintenant_, it goes back and no save starts: the next one asks for the words again.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Changing them**            | _Changer mes mots de récupération_ asks _Changer tes 12 mots ?_ / _Les anciens n’ouvriront plus ton budget. Ils ouvrent encore les sauvegardes faites avant aujourd’hui._ / _Changer_, _Annuler_; then the new words on this screen. They replace the old ones only at _C’est noté_ (09-content § Keys, proposed): until then the old ones open the budget, leaving changes nothing, and asking again shows the same new words. The page stays until they are in place. Only the server's refusal says that nothing changed; without an answer, keep both. Offline: _Disponible en ligne_ (the envelope is rewrapped on the server). |
| **Noted, not in place yet**  | Web, after a key change or _Changer mes mots_: the page stays and says which words open the budget, the row reads _En attente_, and signing out says which to keep. It goes on by itself, back online or at the next sync.                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Sync off, no words yet**   | No slip and no row: the words are made the first time sync is turned on or a backup is saved.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **No words on this browser** | `/phrase` and the kit have nothing to show: once the budget is open and the browser still holds no words, they give way to _Réglages_ (Phase 7, G-1). No row leads there then.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

## Interactions

| Target                            | Gesture | Result                                                                                                                                           |
| --------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| _C’est noté_                      | Tap     | Notes the words, once, and goes on: Home (_Premiers pas_ when setup hasn't begun), or back to the backup that asked for them, whose save starts. |
| _Imprimer le kit de récupération_ | Tap     | The kit in the print dialog.                                                                                                                     |
| _Plus tard_ (first run)           | Tap     | _Premiers pas_; the slip waits on Home.                                                                                                          |
| Back                              | Gesture | Where it came from; the words aren't noted.                                                                                                      |

While the page is there Android takes no screenshot of it and its thumbnail in the app switcher shows nothing (`FLAG_SECURE`, shared with the app lock): the words are read once the window is secured.

## Accessibility

- Opening the screen puts the focus on the heading _Tes 12 mots de récupération_; the words come next, then the warning and the buttons.
- The grid is a group labelled _Tes 12 mots_ (web); each cell is read with its number, _Mot n° 1, abeille_, in order (row by row on the web, down each column on Android), so a screen reader gives the words in order.
- At 200 % text the grid has two columns, still read in order; it never truncates a word, and everything scrolls above the pinned buttons.

## Copy

From [09-content.md](../09-content.md): [Keys](../09-content.md#keys-the-12-words-adding-a-device-unlocking), [Home](../09-content.md#home), [Confirmation dialogs](../09-content.md#confirmation-dialogs).
