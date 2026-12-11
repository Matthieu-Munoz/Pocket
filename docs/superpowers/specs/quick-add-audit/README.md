# Quick add from the dock: audit (2026-12-10)

Run on the Android emulator (1080×2400, 420dpi), main at 0d277d9, the seeded example world.
Code: `apps/mobile/src/ui/add/` (AddScreen, NameRow, EmojiSheet, LineChips, OptionsRow, sheets, draft, lines).
Spec: `docs/design/screens/add.md`, budget "under five seconds from opening to saved".

## The paths, counted

| Path                                | Taps (besides digits)                                                                       | Keyboard switches              | Notes                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------- |
| Planned line in the chips (Courses) | + → chip → ✓ = **3**                                                                        | 0                              | Fine. The one good path.                                                   |
| Planned line not in the chips       | + → Autre… → scroll or search → row → ✓ = **5+**                                            | 0 or 2                         | Sheet lists lines by group, no recents.                                    |
| Unplanned, no name                  | + → ✓ = **2**                                                                               | 0                              | Fast, but saves a row titled "Hors plan" with a dashed `⋯`: useless later. |
| Unplanned, named, with emoji        | + → emoji button → emoji → name field → type → IME ✓ → wait for keypad → ✓ = **7 + typing** | 2 (keypad → keyboard → keypad) | The path you called awful. It is.                                          |
| Same unplanned thing again tomorrow | same 7 + typing                                                                             | 2                              | Nothing remembers "Boulangerie 🥐".                                        |

## Findings, worst first

1. **Naming is a form field bolted under the chips** (`1-open.png`). A labelled "Nom" box sits between the line chips and the options, empty, with a floating label and no placeholder until focused. It reads as a required form field on a screen whose whole point is "nothing is required".
2. **The keypad and the save key vanish while you name** (`3-name-keyboard.png`). Focusing _Nom_ slides the keypad away; the IME ✓ only closes the keyboard (spec: "doesn't save"); then the keypad slides back and you tap ✓ again. Two keyboard swaps and two "done" taps for one expense.
3. **Emoji before name, by hand, every time** (`2-emoji-sheet.png`). The order is backwards: you pick 🥐 from a 48-cell grid, then type "Boulangerie". The name already tells us the emoji. The grid has no labels, no search, no recents, and the dashed `⋯` button that opens it says nothing about what it does.
4. **Nothing is learned.** Every unplanned expense starts from zero: no suggestions from past names, no "Boulangerie 🥐" chip, no remembered emoji, account or line for a name. Unplanned spending is mostly the same dozen places (boulangerie, pharmacie, tabac, parking, café), so this is the biggest speed loss.
5. **Two fields for "what was it".** Unplanned rows use _name_ (title) while planned rows use _description_ (subtitle): see `7-activity.png`, "Hors plan / Pharmacie" (an old row whose label went in the description) next to "Boulangerie / Hors plan". The person has to know which field to use; the list shows them inconsistently.
6. **The layout jumps on chip select** (`1-open.png` → `4-line-picked.png`). Choosing a line removes the name row and the centered middle re-centers: the amount drops about 140px and every chip moves under the thumb. Tapping the next thing after a chip is a guess.
7. **"Hors plan" is framed as the absence of a choice.** The caption "Hors plan si aucune ligne n’est choisie" plus the `⋯` placeholder make unplanned feel like an error state, when it is a normal, frequent outcome.
8. **The chips are bills, not shops.** The first chip is "Électricité 68 €" (a due bill). From the dock, at a till, a bill is almost never what you are logging; due bills belong to validation, not the quick add.
9. **The options row is cut off** ("Descripti…" at the edge). Description and Étiquettes are labelled, not icon-only as the spec says, so the row overflows at 100 % font.
10. **Discard asks even when nothing was typed** (`6-discard.png`): picking a chip with 0 € and closing asks "Abandonner les modifications ?". Spec says it asks only once an amount was typed.
11. **No feedback on what the expense did.** Saving from Home settles the number; nothing says "Courses: 90 € left this week" or where the unplanned one went. On Plan or Comptes, the snackbar only says "Dépense enregistrée".
12. **The emoji set renders in the system font** (Noto Color Emoji on Android, Segoe/Apple elsewhere): flat, inconsistent across web and Android, and visually unrelated to the app's own avatars.

## What is good, keep it

- Keypad in thumb reach, from the first frame, before data loads.
- The amount as the only big thing.
- Planned line in one tap, account switching with the line (Courses → Carte titres-restaurant).
- Save is instant and offline-safe; undo snackbar.

## Emoji pack options

The saved value stays the Unicode emoji (the API and old rows don't change); only rendering swaps to bundled images, the same on Android and web.

| Set                                           | Look                                   | License                             | Fit                                                                                          |
| --------------------------------------------- | -------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------- |
| **Microsoft Fluent Emoji, 3D**                | soft 3D, rich, very legible at 24–40dp | MIT (check the repo's LICENSE file) | Best match for Pocket's warm, tactile look. PNG; ship only our curated set, resized to WebP. |
| Fluent Emoji, Flat / Color                    | flat, same family                      | MIT                                 | Lighter fallback if 3D feels heavy at chip size.                                             |
| Noto Color Emoji (today, via the system font) | flat, cartoony                         | Apache 2.0 / OFL                    | What we have; differs per platform on web.                                                   |
| Twemoji                                       | flat, dated                            | CC BY 4.0 (graphics)                | No gain over Noto.                                                                           |
| OpenMoji                                      | outline, hand-drawn                    | CC BY-SA 4.0 (copyleft)             | Distinct but clashes with filled avatars; share-alike.                                       |
