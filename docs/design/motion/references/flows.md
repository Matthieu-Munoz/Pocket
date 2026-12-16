# Connected workflow contracts

Treat monetary values as integer cents. The demonstrations use synthetic data. They exercise timing and transitions. Production state always comes from Pocket.

## [Quick Add](../../motion-library.html#sample-quickFlow)

In the demonstration, 785,65 € − 4,20 € shows 781,45 €. Undo returns 785,65 €. In the [production forecast fixture](../../../../packages/shared/src/views/home-forecast.test.ts), 785,65 € available minus 277,80 € planned gives **507,85 €**. Spending 4,20 € within Courses leaves 781,45 € available and 273,60 € planned. The forecast remains **507,85 €**. No roll, highlight or duplicate announcement on an unchanged figure.

The existing [web](../../../../apps/web/src/ui/add/add-screen.tsx) and [Android](../../../../apps/mobile/src/ui/add/AddScreen.tsx) branches own the outcome.

- A step-two suggestion saves once. Online creation offers Undo on every tab including Home. Web uses its existing one-dialog layout at wider widths. Android direct saves retain the existing origin-specific notice condition.
- Edit selects without saving. Explicit save closes with no creation snackbar. A rejected or failed save keeps the draft editable. Show a success accent only after actual success.
- Android shows its first queued offline notice per offline period and suppresses later ones. Web Add uses its browser notice on offline creation. An edit does not consume Android's first notice. Reconnection cannot replay local feedback.
- Cancel, go back mid-entry and double-submit. Preserve the exact draft and the existing unsaved-changes guard. No delayed action after leaving.

## [Activity](../../motion-library.html#sample-activityFlow)

Android claims the row at 16 dp left and at least twice the vertical travel. Scroll takeover is final. A release at or beyond 40% commits once irrespective of speed. Reversal, another finger and cancellation restore. A pending transfer uses its own neutral Ignore semantics. Retain the web action, menu and screen-reader alternatives. Undo restores the original position, even after rapid replacement of a notice. A failure cannot leave a hidden actionable row.

## [Upcoming payment](../../motion-library.html#sample-paymentFlow)

68 € is already planned. Confirming 71,20 € changes the fixture by 3,20 €, giving 782,45 € before Undo. Apply the actual production calculation once. Cancel or fail without an ink transition. On success retain the original confirmation, notice and reversal. A remote posting gets the quiet path.

## [Offline to synced](../../motion-library.html#sample-offlineFlow)

Acknowledge the local write immediately. Keep pending while disconnected or sending. On failure stop the spinner, preserve local data and permit the existing retry. Clear pending on success only. Remote updates cross-fade without navigation or celebration. The simulated waiting time and progress are illustrative. Do not invent progress percentages.
