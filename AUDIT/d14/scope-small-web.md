# D14 scope: small-web

Read-only scoping brief from 18 Dec (fresh agent). Check against the code before relying on a line.

BRIEF: small-web lane (Pocket, branch polish-audit, read-only scoping)

Source of truth: AUDIT/decisions.md D14 items 5, 6 and 7 (lines 105-111). D14 supersedes D12's first point, D3 for the line-icon field, and the WT6b deferral.

== 1. À venir "Ligne par ligne" stacks under 300px (D14.5) ==
What exists:

- apps/web/src/ui/ahead/ahead-content.tsx, `Timeline()` (L325-505). There is one 3-column grid: name, strip, amount. Each `[data-line]` row is `col-span-full grid-cols-subgrid` with `gridRow: row+1`. `Reader` (apps/web/src/ui/ahead/forecast.tsx L70, role=slider "Mois affiché", pointer-drag plus keys) is placed `col-start-2 row-span-full` over the strips. An axis row (first and last month) sits under it.
- Under narrow (`--breakpoint-narrow` = 18.75rem = 300px), the wrapper is `max-narrow:overflow-x-auto` and the grid is `max-narrow:min-w-72`, so it scrolls sideways. This is D12's behaviour and the comment at L376-383 documents it.
- e2e: apps/web/e2e/ahead.spec.ts L165-238. It covers widths 1440/1024/375/360/320, row height ≤49, the 96px and 84px columns at 320, and the icon hidden below 350. No width under 300 is tested.
- Android: apps/mobile/src/ui/ahead/AheadScreen.tsx `Timeline()` (L385-600). Widths are fixed percentages (L785-789: NAME 31%, CELLS 42%, AMOUNT 27%), and the Reader is absolute at `left: NAME, width: CELLS`. There is no fontScale handling. At 200% font the name wraps to many lines inside 31% and the amounts are crammed into 27%, so it has the same problem. Fix it too, using the `stacksAt(fontScale)` helper already used by Add (apps/mobile/src/ui/add/WhatStep.tsx, font-scale.ts).

What to build (web):

- Under max-narrow, switch to a 2-column grid `[minmax(0,1fr)_max-content]` (strip, amount). Each line takes 2 grid rows:
  - name row: `col-span-full`, with the icon (already hidden <350) and the expand button.
  - strip row: the strip plus the amount.
  - Remove `max-narrow:overflow-x-auto` and `max-narrow:min-w-72`.
- Scrubber rework. A row-span-full overlay would cover the name rows, and those hold expand buttons. So under narrow:
  - (a) Draw one standalone Reader as a slim month track (the axis strip, h-8, the marker box) above the rows, with the first/last month captions under it.
  - (b) Draw the selected-month marker per strip as a non-interactive outline: one absolutely positioned span per strip, `left: percent(index/len)`, the same transition as now.
  - Keep the same slider name (`C.linesMonth`), keys and Escape-to-clear. Keep the overlay layout ≥300px untouched (locked).
- Easiest way to share markup: compute `rows` and `placement` once, then render `grid-template-rows` as `repeat(rows*2, auto)` under narrow via a container query (the section is already `@container`), or via a `max-narrow:` variant on `gridRow` (CSS vars `--r1`/`--r2` per row). Keep `[data-line]` and `[data-amount]` so the tests still apply.
- Update the comment at L376-383 and the D12 line in docs if it is quoted. The À venir screen doc (docs/design/screens/ahead.md or wherever the "200 % zoom" sentence lives) needs the stacked layout described. Check docs/design/prototypes/README.md's À venir decision table for "Ligne par ligne".

Android: when `stacksAt(fontScale)` holds, render the name as a full-width row above a `[CELLS flex:1 | AMOUNT auto]` row. The Reader moves from the absolute overlay to its own track above the rows. The per-strip marker uses the same `left` shared value (the reduced-motion path is already there, L405-412).

Tests:

- Web e2e: a new case at width 280 and at 320 with 200% zoom (`page.setViewportSize({width:640})` plus `zoom` via the narrow.ts helpers `expectNothingCutNarrow`, apps/web/e2e/narrow.ts L208). Assert that `document.body.scrollWidth` ≤ width, that `#lines` has no scrollWidth > clientWidth, that each name's box sits above its strip, and that the slider responds to Home/End/Escape.
- Unit: apps/web/src/ui/ahead/ahead-content.test.tsx (the slider is still one).
- Android: AheadScreen.test.tsx with a mocked fontScale 2 (stacked row; Reader not absolute).

Risks: the locked ≥300 layout must not move (the existing 320/360 tests guard it). Pointer capture on the new standalone track. The subgrid row count changes.

== 2. "Sans nom, hors plan" emoji button (D14.7, WT6b) ==
What it does today (commit 7df8264a, "expose expense emoji choices"):

- Web apps/web/src/ui/add/what-list.tsx L229-236 renders `EmojiPicker` for `row.named || row.key === "none"`. The trigger aria is "Émoji, Sans nom, hors plan · Choisir un émoji" (emoji-picker.tsx L27, L520).
- The pick is stored per row key in add-screen.tsx; `whatRows` (what-rows.ts L245) puts it on `{kind:"none", emoji}`, and `applyWhat` (draft.ts) saves the transaction with `name:""` and `emoji`.
- Unlike named rows, it does NOT create a name memory (mobile what-rows.ts `withEmoji` comment).
- Android has the same: WhatStep.tsx shows a text button "Changer l'émoji" (ADD_COPY.emojiTitle) under the row for named rows plus `none`, while long-press stays named-only. draft.ts has `{kind:"none"; emoji?}`. Editing round-trips through `editRowFor`/`currentParts`.

Why it was added: to let an unnamed, off-plan expense still be recognisable in Activité (the commit makes "expense emoji choices" visible instead of long-press only).

How it shows later:

- shared `rowName()` (packages/shared/src/ui/row-name.ts L50-54) returns primary "Hors plan" with `emoji: tx.emoji`.
- Web activity/rows.ts `rowAvatar` L133-148 draws it in the dashed unplanned circle. Android activity/days.ts L381 does the same.
- So today it is the only thing that tells two "Hors plan" rows apart, but nothing in Add says so.
- Side bug to fix while there: web `rowAvatar` computes `emoji` but drops it on the group branch (L141-145). Android passes it (days.ts L378), so on web a named operation on a line loses its emoji. Fix it: `emoji` goes on the `{kind:"group"}` branch.

Design proposal:

- Meaning: "a mark for this one expense". It is the avatar Activité shows for it (in the dashed circle). It is not remembered and is not a name.
- Row:
  - The `none` row's avatar becomes the button itself: the dashed circle shows the chosen emoji, or a subtle `add_reaction` glyph when none is set. That replaces the separate trailing "Émoji" button, so the choice is shown where it lands.
  - The subtitle reads "Hors plan · avec 🍕" once one is picked, or adds the sentence "Émoji affiché dans Activité" as the picker's supporting text.
  - Picker title for this row: "Émoji de cette dépense". Supporting line: "Il s'affiche dans Activité. Il n'est pas retenu." (09-content wording, owner to confirm.)
  - Spoken: "Émoji de cette dépense, Sans nom, hors plan".
- Tapping the row body still saves. The avatar or button is a separate target (48px), as now.
- Android: the same. The avatar Pressable opens EmojiSheet; drop the text button for `none`; add the custom action "Choisir l'émoji" for TalkBack.
- docs/design/screens/add.md: L92 currently says "_Sans nom_ have no long-press", and L138 says only named rows carry the button. Rewrite both, and add the meaning and the no-memory rule. Add the new strings to docs/design/09-content.md § Add, and to the copy list at add.md L172.

Files:

- Web: apps/web/src/ui/add/{what-list.tsx, emoji-picker.tsx (title/supporting props), what-rows.ts (subtitle)}, apps/web/src/ui/activity/rows.ts.
- Android: apps/mobile/src/ui/add/{WhatStep.tsx, EmojiSheet.tsx, copy.ts, what-rows.ts}.

Tests:

- what-list.test.tsx / WhatStep.test.tsx: the none-row avatar opens the picker, the chosen emoji shows, a save carries the emoji with name "".
- what-rows.test.ts: no memory is created.
- web rows.test.ts: a group avatar keeps the emoji.
- e2e add.spec.ts: the existing emoji cases.

No schema change (`transactions.emoji` exists; packages/shared/src/domain/transactions.ts L76).

== 3. Per-line icon (D14.6, AM13/RA-07) ==
What exists:

- Lines have no icon. `lineFields` is in packages/shared/src/domain/lines.ts L45-81; `lineSchema` is L141 and `lineCreateSchema` L160. Groups have `icon` (groups.ts L35). The curated set is in packages/shared/src/ui/group-icons.ts (`GROUP_ICON_THEMES`, `isGroupIcon`, `groupIconLabel`).
- Web picker: apps/web/src/ui/plan/icon-picker.tsx `IconPicker({legend,value,onChange,disabled})`, a radio grid used by group-editor.tsx L132. Reuse it. Add an optional "Icône du groupe" first cell (value null) via a new prop `inherit?: {icon, label}`.
- Android: apps/mobile/src/ui/plan/IconGrid.tsx (group editor). Reuse it in LineFields.tsx / LineEditorScreen.tsx.

Contract:

- `icon: z.string().refine(hasNoNul).refine(isGroupIcon).nullable()` in `lineFields`. Default null in the create schema. Mobile's sqlite cache holds JSON bodies, so parse old rows with `.nullable().default(null)`.
- Add a helper `lineIcon(line, group): string` = `line.icon ?? group.icon` in packages/shared/src/ui/group-icons.ts.
- DB: packages/db/src/schema.ts `lines` (L219) gains `icon text` (nullable). Run `pnpm db:generate` and commit the SQL in packages/db/drizzle/. No backfill needed (null = group's icon).
- Consumers to switch to `lineIcon`: packages/shared/src/views/outlook.ts L83/L199 (child line rows), renewals.ts L241, Home line rows, Plan board bars, Activité avatar (README L94: "the tile has the line's colour and icon"), Add rows.

Web editor: apps/web/src/ui/plan/line-form.ts (`LineForm`, `emptyLineForm`, `lineFormFromLine` L132, `lineBody` L175) plus line-editor.tsx (a picker field opening a dialog with IconPicker, named "Icône").

Tests:

- shared lines schema (invalid icon rejected, null ok)
- line-form.test.ts round-trip
- line-editor.test.tsx
- mobile line-form.test.ts / LineFields.test.tsx
- outlook/renewals view tests (line icon wins)
- the web API lines route test

Risks: a migration plus a backup at deploy, per D14.1. Offline op replays from older clients that lack the field. Archived lines.

== Small follow-ups ==
a) Whole-sentence plurals. Move them to `plural()` (packages/shared/src/format/words.ts L9; 0 and 1 are singular) and build each verb and participle with plural:

- apps/web/src/sync-mode/logic.ts L296 `unsentCard`, L308 `unsentMayMiss`, L315 `unsentDeleteTitle`
- apps/web/src/ui/system/nav-sync.ts L27 `notSentYet`, L32 `couldNotSend`
- apps/web/src/ui/plan/plan-copy.ts L19 `deleteLineBody`, L27 `archiveGroupTitle` (`lines > 1`), L33 `notStartedText`
  Watch out: `=== 1` vs `plural`'s `<2` changes 0. Check each one's 0 case in the tests (e.g. "0 ligne ne commence…").
  Then set KNOWN in apps/web/src/lib/words-guard.test.ts L29-31 to 0 for these three files, i.e. remove the entries.

b) Words guard misses template literals. `HAND_RULE` (words-guard.test.ts L16) ends `\?\s*["']`, so `? \`` isn't caught. Today it misses L308, L315 and plan-copy L27/L33.

- Change it to `["'\`]` in the web guard and the shared twin (packages/shared/src/format/words-guard.test.ts L26).
- Recount KNOWN: run both guards after (a). The shared twin's L73 self-test already expects the template case to match, so fix the regex to satisfy it.
- Add a web self-test of the same kind.

c) Plan board carry hint spoken as shown. packages/shared/src/views/plan-board.ts `hintFor` L222 returns `dont ${formatMoney(carried)} reportés`, and L259-263 joins `hint` into `spoken`.

- Add `spokenHintFor` (or a `{shown, spoken}` return), using `dont ${spokenMoney(carried)} reportés` for the spoken string.
- apps/mobile/src/ui/plan/PlanBoard.tsx L288 fallback `${name}, ${hint}, …` builds from `row?.hint`. Make it prefer the row's spoken hint (or drop `hint` when `row` exists; the fallback is reached only for groups, where hint = `PLAN_COPY.lines(count)`, which is fine).
- Test: plan-board.test.ts, a carried line's `spoken` contains spokenMoney's words, not "€".

Note: web Activité `rowAvatar` drops the emoji on group rows (item 2). That is a real parity bug and belongs in this lane.
