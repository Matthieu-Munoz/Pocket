# Rapports, Clôture and Point de la semaine motion decisions, 18 December 2026

[Rapports guide](../../screens/reports.md) · [Clôture guide](../../screens/month-close.md) · [Point de la semaine guide](../../screens/weekly-check-in.md) · [Locked designs](../../prototypes/README.md#rapports-what-was-locked) · [Interactive library](../../motion-library.html#sample-pocketClose)

The owner approved every changed motion of the three locks on web and Android, with reduced-motion fallbacks (D14.9, `AUDIT/decisions.md` D14). Rapports comes to Android, opened from Plan (D14.2). Home's opened line now scrolls above the dock (D14.4). These are design approvals: implementation stays **missing** or **partial** until the screen lanes build the locks and record test, visual, reduced and device evidence.

## What changes

| Interaction | Decision |
| --- | --- |
| `reports.chart.open-the-report` | Arrives at rest on both platforms, the columns and the four bars drawn at their values. Only a change moves them. Specimen `readMonth`. |
| `reports.chart.select-a-month` | The one reader (À venir's, `ahead.pocket.read`): tap, drag or the arrow keys read a month. The figure follows at once, the other columns dim, × appears. The same month again, ×, Escape or End comes back to all. Reduced: final values at once. |
| `reports.month.change-the-breakdown-month` | The four bars ease to the month's lengths over 450 ms on the standard spatial curve, from the painted value. The order never moves. Specimen `bar`. |
| `reports.detail.choose-a-group-bar-or-hors-plan` | A bar opens in place (Home's `lineOpen`, 193 ms) instead of leaving for Activité. The panel ends with _Voir les opérations_. |
| `reports.chart.hover-or-focus-a-month`, `reports.segment.switch-between-six-and-twelve-months` | Replaced by the reader. They retire, with replacement `reports.chart.select-a-month`, in the change that removes the old chart and `range-buttons.tsx` (x-web-reports), so the old files' receipts stay valid until then. |
| `close.step.continue-or-return-through-the-review` | Home's slips, the front one tall. An answer drops the slip by its height (260 ms, exit curve), the pocket moves up (350 ms) and the next slip rises 28 px (300 ms). No step count. Every answer has _Annuler_. Specimen `slip`. |
| `close.radio.choose-what-happens-to-the-leftover` | Comptes' filled pots: the chosen pot's level fills, or empties when the month went over, over 450 ms; − and + move 10 €. Nothing is chosen in advance. Specimen `laterLevel`. |
| `close.close.cloturer-the-budget-month`, `check-in.finish.terminer-the-weekly-review` | After the last slip, the stroke of + is drawn across the pocket's top from the left (300 ms after 250 ms). New specimen `pocketClose`; the old `close` specimen (a mark beside the month) is retired. The check-in has no _Terminer_: it is done after the last slip, _Plus tard_ included. |
| `check-in.chip.assign-a-line-to-an-unplanned-transaction` | Choosing a line counts _Reste à dépenser_ and the amount per day up by what that line still had planned, over 450 ms from the painted value. Specimen `planSave`. _Laisser hors plan_ is an answer and changes no figure. |
| `home.lines.reveal-above-the-dock` (new) | When an opened line's panel would end under the floating dock, the page scrolls by the overrun plus `space.4`. Never above the bar's top, never back up, nothing on closing, nothing without a dock. Home only. Reduced: the scroll happens at once. `home.lines.open` links to it. |

Every reduced form takes the final value at once, without travel or counting. Haptics stay on the qualifying action only: `CONFIRM` on _Clôturer_ and on the check-in's last answer, none for the stroke itself.

## Platform owners

- **Web:** `apps/web/src/ui/reports/`, `ui/close/`, `ui/checkin/`, and `ui/objects/spending-bar.tsx` for the reveal (opt-in from `ui/home/home-screen.tsx`, below `medium` only).
- **Android:** a new `apps/mobile/src/ui/reports/` opened from Plan (until it exists, the Rapports area's Android owner is `ui/plan/PlanScreen.tsx`), `ui/close/`, `ui/checkin/`, and `ui/objects/SpendingBar.tsx` with `ui/system/screen-scroll.ts` for the reveal. The reveal's first version (removed in `512c7500`) scrolled too far while the line above was closing: measure the settled layout.

## Verification boundary

`pnpm motion:build`, `pnpm motion:check` and `pnpm motion:test` pass with the new entries: 86 samples and 364 interactions, the offline library in full and reduced, light and dark, with axe and no network. The `pocketClose` sample was looked at in Chromium in both modes. Nothing here was observed in the apps: the screen lanes owe the component tests, the browser checks at 320, 360, 390 and 1440 px, the emulator at 1.0 and 2.0 font in both themes, and the reduced-motion runs.
