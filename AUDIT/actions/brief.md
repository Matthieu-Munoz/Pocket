# Inventory brief: every action a person would naturally try

The owner's words (23 December 2026): "Let's go over the whole app and make sure all possible intuitive actions are implemented. Like anything the user might try and think would happen, if it's relevant, then we implement it. It's a huge process, fill in all the gaps and think of everything."

You are reading, not fixing. Change no file except your own `AUDIT/actions/raw/<area>.md`. Work in this worktree only (branch `actions-round`). Quote the repo path: it has a space.

## How to work

- Run `graphify query "<question>"` before any grep or source read (`graphify-out/` is linked here), then open only the lines it points to. `graphify explain`, `graphify path` and `graphify section "<heading>"` help too. The graph may lag: the code is the truth.
- For each screen, sheet, object and row of your area, on **web** (`apps/web`) and **Android** (`apps/mobile`), list what a person would try, then **confirm in the code what happens today**. Never call something missing without having looked for it: give the `file:line` where it would be, and what is there.
- The locked prototypes (`docs/design/prototypes/README.md`) define the resting look and the owner's rulings. `docs/design/patterns.md`, the screen docs in `docs/design/screens/` and `docs/spec/03-features.md` say what was decided. Cite the ruling when one settles a candidate.
- Compare the two apps: an action on one and not on the other is a gap unless the platform explains it. Compare the same object across screens: an action offered in one place and missing in another is a gap.

## What a person tries (extend it; it isn't a checklist to stop at)

- Press any figure, bar, label, icon, date, account name, group or month, to see what is behind it or to edit it. Things that look pressable and aren't, and the reverse.
- Hold on a row or an object, right click on web, swipe a row, drag to reorder, swipe between months or pages, pull to refresh, press the active tab to go to the top, press outside or drag down to close.
- On a row: edit, duplicate, repeat today, delete, move to another line, account, date or month, split, refund, mark paid or skipped, add a note, archive, restore.
- Undo after every reversible change, and a way back from every mistake. A leave guard where typing would be lost.
- Web keyboard, as standard widget keys: Enter saves, Escape closes, arrows move, Tab order, focus after a delete. Copy and paste of French amounts. Browser Back and Forward, links that open in a new tab (is it a real `<a href>`?), addresses that can be reloaded or bookmarked.
- Android: system and predictive back, the keyboard's Next and Done, launcher shortcuts, sharing text or an amount into the app, a notification that opens the right place, state kept after rotation or the app being killed.
- Typing: a sum in an amount field (`12+3,50`), a past date, a name that suggests its line and account, creating a missing line, group, account, pot or tag from the picker instead of leaving.
- Search, filter, sort, jump to a month or to today, copy an amount.
- Empty, offline, error, closed-month, future-month and archived states: does each offer the obvious next action?

## Rulings that already settle some candidates (don't re-propose, but list them once as `rejected` with the source)

- App-wide keyboard shortcuts on web: Never (03-features, owner's call). Standard widget keys are fine.
- Editing many at once, merging two lines: Later. Home-screen widget: Later. Hide amounts: Later. Calendar view: Later.
- No swipe on the content to change month; swipe on the month heading only (patterns § Moving). Row swipe is one direction, delete only.
- Never: receipt photo, location, pending/cleared, other currencies, custom reports, AI, bank sync, sharing a budget, splitting costs.
- No future-dated operations. No actions inside notifications in v1. No red, no guilt. No permanent explanations.

## Verdicts

`build` (a person would try it there, it helps them run this budget, nothing rules it out) · `there` (works today) · `native` (the platform does it, or it is still on purpose) · `no` (not relevant, one reason) · `rejected` (a ruling, cite it) · `owner` (would change a locked screen's resting look, what a figure means, or stored data that older installs can't read).

## Output: `AUDIT/actions/raw/<area>.md`

One table per screen or object, tight rows, no prose padding:

| ID | Element | What a person tries | Web today (file:line) | Android today (file:line) | Expected | Verdict and reason | Value (H/M/L) | Size (S/M/L) |

IDs are `<PREFIX>-01`, `<PREFIX>-02`… Include the `there` rows, compactly (several gestures may share a row), because the matrix has to show what was checked. After the tables add:

1. **Top gaps**: the `build` rows ranked by value, each with the files a fix would touch on each app, the shared command it would use (`packages/shared/src/commands/*`) or needs, and any resting look it would alter.
2. **Bugs found on the way** (wrong outcome, not a missing action), with file:line and how to reproduce.
3. **Not checked**, and why.

Write in simple English, with the app's French labels in italics. Reply with at most 30 lines: counts per verdict, the ten best gaps, any bug, and what you could not check. The file holds the detail.
