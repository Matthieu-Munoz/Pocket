# The matrix on the Keel base

Read in the code at `39a5f570` (`main` + `keel-landing` `905479d4`), 23 December. Nothing was run. W = `apps/web/src/ui`, M = `apps/mobile/src/ui`, S = `packages/shared/src`.

## Rows credited to Keel

Closed where they apply: HZ-25, 34, 45, 46, 77, 97; LG-04, 05, 26; PL-08, 19, 42, 66, 82. HZ-34 and PL-08 on web were already right on `main`.

- **HZ-33, both apps:** the bar's lines open, but with all months read the list is not bounded to the months shown (12 at most). Back to `build`, lane `lookback`.
- **PL-81, both apps:** an unpaid subscription payment inside the current budget month is shown and counted; one dated before it is not (`S/views/renewals.ts`, `date < input.range.start`). Kept: counting it would change the total due.

## `build` rows Keel changed

LG-06 is closed on web, still open on Android (vibration only).

Still to build, on code that moved. Lanes read this before the raw evidence:

| Rows                       | Lane builds on                                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| LG-02, PL-41, TD-69, AC-69 | The new shared parser, `S/format/money.ts:99` and `W/add/amount.ts:97`. A sum now shows an error on web Add and sheets |
| LG-50                      | `searchTerms`, `S/views/search.ts:317`. `12` is still read as an amount                                                |
| HZ-35, HZ-36               | Web rows carry a key (`W/reports/reports-view.ts:225`); Android has the route `/activity/history`                      |
| HZ-42                      | The amount is its own state: `W/reports/prevoir.tsx:105`, `M/reports/ReportsUnplanned.tsx:186`                         |
| HZ-44                      | `plannedHabits`, `S/views/rapports.ts:550`, returns no line id: add it there                                           |
| HZ-53                      | `S/commands/due.ts:168` falls back to a live account. Date and account still can't be chosen                           |
| HZ-66                      | `W/close/close-lock.ts:595`, `M/close/close-page.ts:540`: the line can be a net sentence naming no purchase            |
| PL-49, PL-72               | Android's leave logic is `M/plan/use-editor-exit.ts:28`                                                                |
| PL-75, PL-76, PL-80, PL-85 | A subscription can have several rows, keyed by `r.key`; `readOnly` rows offer no edit                                  |
| TD-06, AC-03               | _C'est fait_ and _Ignorer_ send `expectedAmount`: a corrected amount must be saved first or passed through             |

## Bugs reported as fixed on Keel

Confirmed in the code: automatic payments skip an archived account (`S/commands/automatic.ts:194`); Rapports opens the tapped bar's lines; web Point takes a negative bank balance (`W/checkin/checkin-screen.tsx:502`).
