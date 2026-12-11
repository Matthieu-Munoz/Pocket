# Quick add: amount, then "C'était quoi ?" (design)

Date: 2026-12-10. Branch `feat/quick-add`, cut from `main`; built beside Phase 5 and merged after it.
Audit that led here: [quick-add-audit/README.md](quick-add-audit/README.md).

## Why

Adding an expense is the app's most important feature, and the spec's budget is under five seconds from opening to saved ([add.md](../../design/screens/add.md)). Spending on a planned line nearly meets it (3 taps). Spending outside the plan doesn't: a named one costs 7 taps plus typing and two switches between the keypad and the system keyboard, the emoji is picked by hand before the name is typed, and nothing is remembered, so "Boulangerie 🥐" is typed again every time. The owner wants the whole flow quick, easy and simple, and the naming step to feel like part of the flow, not a form field.

## Goals

- Every everyday expense, planned or not, saved in **+ → digits → one tap on screen 2** (3 taps plus the digits).
- Naming happens by **search and memory**: what you logged before comes back as one row, with its emoji, line and account.
- A **new name** costs typing it plus one tap; its emoji is guessed.
- One answer to "what was it?" across the app: a **name** any expense can carry, shown as the row's title.
- A better-looking, consistent emoji set on Android and web.

## Non-goals

- No change to the plan model, lines, groups, pots, month close or sync.
- No automatic categorisation by bank import, receipt scan, location or AI.
- No change to the keypad component itself, beyond the save key's label and icon.
- No new data table for "merchants": memory is derived from transactions.

## Anti-goals (a failure even if it works)

- Saving takes more taps than today for the planned path.
- Screen 2 asks something before you can save (a required field, a forced line choice).
- The screen moves under the thumb after a tap (the old chip-select jump).
- Suggestions so clever they are unpredictable: the same history must give the same order.

## Approaches considered

1. **Line chips plus a smarter name field.** Keep today's screen, add recent names as chips, guess the emoji, save from the keyboard. Smallest change, but it keeps two concepts (line versus name) and the screen stays crowded. Not chosen.
2. **One search over lines and remembered names, one screen (A).** Suggestions under the amount, a search sheet over the keypad, ✓ saves. Not chosen: it keeps the crowding and the jump, and choosing and saving stay two taps.
3. **One search, two steps (B), chosen.** Screen 1 is the amount; screen 2 is "C'était quoi ?" where tapping a row saves. The answer to "what" is the save, screen 2 has room for six or more readable rows with what's left on each line, and nothing jumps.

Owner's decisions, in order: approach 3 (one search, two steps); names on every expense, not only those with no line; a new name saves at once, outside the plan, with an optional "Ligne…" button; Android and web built together.

## The flow

### Screen 1: amount

- The close button and the type switch _Dépense / Revenu / Virement_ at the top, the amount in the middle, the keypad at the bottom, as today.
- Nothing else: no line chips, no name row, no options row (they move to screen 2).
- The tall key reads **Suivant** (icon `arrow_forward`, content description _Suivant_). Pressing it with no amount keeps today's errors (_Indique un montant_, _Le montant doit être supérieur à 0_, `REJECT` haptic).
- If the line is already known when Add opens (`?line=`, a line's _Ajouter_), or the target is a pot payment (`?pot=`), the key stays **✓ Enregistrer** and saves without screen 2, as today.
- The launcher shortcut and the evening reminder open screen 1.

### Screen 2: "C'était quoi ?"

```
┌──────────────────────────────────────┐
│ ←   4,20 €                           │ back to screen 1; tapping the amount does the same
│ ┌──────────────────────────────────┐ │
│ │ 🔍 C’était quoi ?                │ │ search field, not focused on arrival
│ └──────────────────────────────────┘ │
│ 🥐  Boulangerie                       │ remembered name, outside the plan
│     Hors plan                         │
│ 🛒  Carrefour            reste 90 €   │ remembered name on a line
│     Courses                           │
│ 🛒  Courses              reste 90 €   │ a line
│ 🍸  Sorties              −20 €        │ a line over its plan
│ 💊  Pharmacie                         │
│     Hors plan                         │
│ ⋯   Sans nom, hors plan               │ always last
│                                      │
│ [Compte courant] [Aujourd’hui] [Note] [Étiquettes] │ options row
└──────────────────────────────────────┘
```

- **Tapping a row saves and closes.** `CONFIRM` haptic, today's exits. Because a tap saves, every save from screen 2 shows the snackbar with _Annuler_, Home included (where the number also settles), and the text says where it went: _Courses : reste 85,80 €_ for a line, _Courses : 2,40 € de dépassement_ over its plan, _Boulangerie enregistrée_ outside the plan (K2, a consequence of the row saving: the patterns doc had refused save-on-tap because a mis-tap would need an edit).
- **Rows** (two-line list items, 56dp+): avatar (the name's emoji, else the line's group icon, else the dashed unplanned avatar), title (the name, else the line), subtitle (the line, else _Hors plan_; for a bare line row, no subtitle), trailing text: what's left on the line this period, in pencil when over (_−20 €_). Rows without a line show no trailing text.
- **The suggestions** (no query): up to 8 rows ranked as in [Ranking](#ranking), then _Sans nom, hors plan_ always last. Due bills are not suggested (they stay reachable by search and _Toutes les lignes_).
- **Searching:** focusing the field opens the system keyboard; the list above it filters as you type over remembered names and lines (accent- and case-insensitive, `searchKey`), keeping the ranking, except that a name or line titled exactly as typed comes first (so typing a whole known name and pressing the action key brings it back, never a second _Créer_). Under the matches, **_Créer « Pressing »_** with the guessed emoji, and at the very end **_Toutes les lignes_** (the existing picker sheet, grouped by group). The keyboard's action key picks the first row and saves.
- **_Créer « … »_** saves at once: the typed name (trimmed, 60 characters at most), the guessed emoji, no line (_Hors plan_), the default account. A trailing **_Ligne…_** button on the same row opens _Toutes les lignes_; picking a line there saves with that line.
- **Remembered rows bring their memory:** the emoji, line and account last used with that name. A line row brings the line's default account, as today. The options row shows the global defaults; a row whose own account differs says so in its subtitle (_Courses · Titres-resto_), so nothing is set silently. An account or date picked by hand in the options row wins over any row's memory.
- **Changing the emoji of a row before saving:** long-press a row that carries a name (a remembered name or _Créer « … »_) → the emoji sheet; the pick applies to this save and so becomes that name's memory. Bare line rows and _Sans nom, hors plan_ have no long-press: an emoji belongs to a name (designer's call).
- **Options row** (bottom, above the keyboard or the gesture bar): _Compte_, _Date_, _Note_ (the description, renamed in the UI), _Étiquettes_, then set extras (_Compte pour décembre_, _Poche Voyage_). Tapping one opens today's sheets. The row never scrolls under the thumb; at 100 % font it fits without being cut (labels shorten: _Note_, icon-only tags until set).
- **Back** (← or system back) returns to screen 1 with the amount kept; from screen 1, close asks _Abandonner les modifications ?_ only if an amount was typed (fixes audit point 10).

### Types

- **Dépense:** as above. Refunds: a **_Remboursement_** toggle in the options row (shown in _Dépense_ only). With it on, suggestions are the spending lines and names used on refunds or expenses, rows read _Remboursement · Courses_, and the save is a refund (`type: "refund"`) on that line. A refund with no line is allowed as today.
- **Revenu:** the same screen 2 over income lines and names used on income (_Salaire_, _Vinted_). Income may now carry a name and an emoji (rule change, see [Data](#data)). Due income lines come first, as today, with their planned amount; screen 1 pre-fills that amount in pencil only when Add opened on that line.
- **Virement:** screen 2 shows _De_ and _Vers_ (today's selects) instead of the search, the savings-line chip when the destination pot has an open one, and a **✓ Enregistrer** button; no names.

### Editing

Opened from a transaction's detail: screen 2, with the current choice shown as a selected row at the top and **✓ Enregistrer les modifications** at the bottom (here a row tap selects, it doesn't save, since an edit is deliberate). Tapping the amount opens screen 1 to change it; its key reads ✓ and returns to screen 2. Type changes follow today's rules. Before-Pocket entries: amount and line only, as today.

## Names everywhere

- Any expense, refund or income may carry a `name` and an `emoji`, with or without a line. The description stays as an optional note (_Note_ in Add).
- **Row title** (`rowName` in `packages/shared/src/ui/row-name.ts`, used by Android and web lists and details): the name when there is one, else the line, else _Hors plan_. Subtitle: the line when the title is a name (_Carrefour / Courses_), else what it is today. The avatar: the name's emoji when there is one, else the line's group icon, else the dashed unplanned avatar. Line detail pages (Activity filtered by line) keep the line in the header, so their rows show the name as title.
- Existing data: expenses with a line and a description keep them; nothing is migrated (a description doesn't become a name).

## Ranking

One pure function in `packages/shared` (next to `likelyLines` in `engine/logging.ts`), used by both apps:

- **Candidates:** every distinct name (case- and accent-insensitive key, last spelling wins) used on a live operation of the mode's types in the last **180 days**, plus the mode's lines (`likelyLines` minus due bills).
- **Weight:** each use in the last 30 days counts `1 ÷ (1 + daysAgo ÷ 7)` (the existing formula); uses 31–180 days ago count a flat 0.05 each, so rare-but-real names stay findable by search without crowding the top. A line's weight counts operations on it **without a name** (so "Carrefour · Courses" and "Courses" don't double-count).
- **Order:** weight, then most recent use, then plan order for lines, then alphabetical. Deterministic for the same history.
- **Memory of a name:** from its most recent use: emoji, line (only if that line is still live and offered in this mode, else no line), account (only if still open, else the default).

## Emoji

- **Pack:** Microsoft Fluent Emoji, 3D style (MIT; the builder confirms the repository's LICENSE). No licences screen exists yet (Android Settings arrive in Phase 6), so the MIT notice ships as a bundled file with the assets and in a repo-level `THIRD_PARTY_NOTICES.md`; Phase 6's settings lane gets a card to show it (designer's call). Ship only our set, as 96×96 WebP (Android, bundled) and the same files served by the web app; render with an `Emoji` component on both platforms that maps the Unicode string to its asset and falls back to the system font for anything unknown.
- **Storage unchanged:** the saved value is still the Unicode emoji; the server still checks it against the allowed set.
- **The set** grows from 48 to about 150 everyday emojis, curated by the builder, each with French keywords (`EXPENSE_EMOJIS` becomes a list of `{ emoji, keywords }`; `isExpenseEmoji` keeps working). The existing 48 stay in.
- **Guess:** for a new name, the first emoji whose keywords match a word of the name (`searchKey`, prefix match on words: _pressing_ → 👔, _essence_ → ⛽, _boulangerie paul_ → 🥐); no match → no emoji (dashed avatar).
- **The emoji sheet:** a search field (by keyword), then _Récents_ (the last emojis you used), then the grid; _Aucun émoji_ stays first. One tap picks and closes.

## Web

- **Compact (< 600px):** identical to Android, two screens in the full-page Add.
- **Medium and up (the dialog):** one dialog, two zones: the amount field (focused on open), then **Tab** moves to the _C'était quoi ?_ search, which shows the same suggestion list under it; arrow keys move, **Enter** picks the highlighted row and saves; _Créer « … »_ and _Ligne…_ as on Android. The labelled option rows (_Compte, Date, Note, Étiquettes, Plus d’options_) stay under the list. Edit mode: Enter on a row selects, _Enregistrer les modifications_ saves.
- Activity rows, details and the emoji picker use the same `rowName`, Fluent images and emoji sheet behaviour.
- The web Add loader today fetches only the current and previous budget months (`AddData.transactions` in `apps/web/src/ui/add/add-view.ts`); it must fetch 180 days for the ranking. The phone's cache already holds 13 budget months (`apps/mobile/src/data/month-input.ts`).

## Data

- **No database migration:** `transactions.name` and `transactions.emoji` already exist (`packages/db/src/schema.ts`).
- **Validation** (`packages/shared/src/domain/transactions.ts`): allow `name`/`emoji` on `income` too (today only expense and refund); transfers and adjustments still refuse them.
- **API and sync:** unchanged shapes; both clients already send `name` and `emoji`.
- **Copy** (`docs/design/09-content.md`, `copy.ts` on both apps): _Suivant_, _C’était quoi ?_, _Créer « {name} »_, _Ligne…_, _Sans nom, hors plan_, _Note_, _Récents_, _Rechercher un émoji_, _{line} : reste {amount}_, _{name} enregistrée_ / _enregistré_ (agreement by type), French typography rules (R1).

## Design docs to update

`docs/design/screens/add.md` (rewritten for the two steps), `docs/design/patterns.md` § Adding an expense, `docs/design/components/pocket-components.md` § Line picker / Entry options / Transaction row, `docs/design/09-content.md`, `docs/spec/02-concepts.md` § Transaction (names on any expense or income). The old add.md layout sections go; the audit stays as history.

## Accessibility

- Screen 2 announces _C’était quoi ?_; each row is one node: _Carrefour, Courses, reste 90 euros, enregistrer_ (the action is in the label because a tap saves). Long-press action exposed as _Changer l’émoji_.
- Edit mode rows speak _sélectionnée_ instead of _enregistrer_.
- Keys and rows keep 48dp targets; at 200 % font the list scrolls and the options row wraps to two lines rather than cutting.

## Testing

- Pure functions (ranking, memory, emoji guess, `rowName`, draft transitions screen 1 ↔ 2, save building) by unit tests in `packages/shared` and the apps, test first.
- Android: component tests for screen 1, screen 2 (suggestions, search, create, Ligne…, edit), emoji sheet; a run on the emulator with the seeded world for the three main paths and the tap counts.
- Web: component tests for the dialog's keyboard path and compact layout.
- `pnpm verify` before merge.

## Left to the builder

- The exact 150 emojis and their keywords (French, everyday spending and income).
- Visual details within the design system: spacing, the Suivant key's look, motion between screen 1 and 2 (a shared-axis horizontal transition is the default suggestion), the row's trailing text style.
- Whether the Fluent assets live in `packages/shared` or a new small `packages/emoji` (both apps must load them).
- File and component structure in `apps/mobile/src/ui/add/` and `apps/web/src/ui/add/`.

## Scope taken from Phase 5, and shipping (owner's decisions)

- **Taken over from Phase 5's "Carried from the owner test round":** the emulator checks of Add's naming and emoji screens (360 dp, 100 % and 200 %), the offline Pharmacie 💊 run and TalkBack on the emoji grid, all re-run on the new screens; and the reviewers' pass wave B skipped, for the Add name parts (web-add-name, mobile-add-name), which become this branch's own review. Phase 5 drops them. The six Expo patch updates stay with Phase 5; this branch builds on whatever Phase 5 merges.
- **Ships on its own** once merged after Phase 5: a gate where the owner sees the emulator and web screenshots of the three main paths, then backup, deploy, a new APK, and a _Shipped_ line on the roadmap.
