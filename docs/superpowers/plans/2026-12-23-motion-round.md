# Motion round

The owner's words (23 December 2026): "Let's do a huge Motion/Animation/Transition pass. Find all the misuse, any component that could have them but doesn't, etc. Fill in all the gaps, work until the whole app feels nice, clean, and polished. Consistent and coherent."

Round name `motion`, base branch `motion-round`, cut from main d81cee0d, with `keel-landing` 905479d4 merged in on 23 December (the owner: "Yes, Keel first"). It can only ship after Keel. Ship order, relayed by the coordinating session as the owner's answer of 23 December: Keel, then motion, then actions. That is an order, not an approval to push, merge into main or deploy. The audits read d81cee0d, so check each finding against the merged code. Findings: `AUDIT/motion/audit/*.md` (AF, AS, WF, WA, WB, WR). Law: `docs/design/motion/principles.md`.

## Decisions

- **M1. Fix it once, in the shared part.** A screen gets motion by using a shared helper. A screen never writes its own duration, curve, keyframes or height measurement.
- **M2. The resting look is locked.** No layout, copy, size, colour or resting opacity changes. Nothing loops, no new gesture, no decoration.
- **M3. Bars, levels and charts are at rest on arrival, on both platforms.** The later redesigns (Home's levels "Still on arrival", Rapports "at rest on arrival", both approved in D14) replace the older line in the principles that says bars grow from zero. The hero's yellow stroke is still too: the locked Home prototype never draws it on opening, and neither app ever did. Rows still rise. The principles are corrected.
- **M4. Own changes move, foreign ones fade.** A row you add opens its height and fades in; one you remove fades and closes within 150 ms; undo opens it again. A sync only cross-fades.
- **M5. Every surface that enters also leaves.** Content stays mounted, unchanged and inert until its exit ends.
- **M6. A pushed detail moves one way everywhere.** Android: the native push on every route, a fade when reduced. Web compact: Plan's 30 px slide and fade. Web wide: only the pane cross-fades. Browser back replays no entrance.
- **M7. The slip falls in 260 ms and lifts in 350 ms**, as the owner approved in the prototypes, as named tokens on both platforms (`budget.slipFall`, `budget.slipLift`), with one matching curve each. Home's slips keep their own approved springs: they are shorter and fall less far.
- **M8. A completed money move plays `confirm`**, like a validated bill and a finished transfer: it is the same kind of key action. A refused save plays `reject` everywhere.
- **M9. Reduced motion keeps the fade and drops the movement**, from the first frame.
- **M10. One author for the catalogue.** Lanes do not edit `docs/design/motion/**`, generated previews or receipts. Each lane reports its IDs, decisions and evidence per file; the integrator records them once on the merged tree. A trigger with no ID is reported as a proposed entry that names the approved pattern it applies.

- **M11. The selected segment's tint slides** like the dock's pill (spatial.fast, no check mark, D16.9 stands), on both platforms; it cross-fades when reduced. The approved preview already shows it sliding.
- **M12. Two bar timings, each with a name.** The pocket's big split and level bars keep the locks' 450 ms (`budget.plan`) with one named curve; every other bar uses standard.spatial.default. Where a lock gives no 450 ms, it is the second.
- **M13. No View Transitions on web this round.** `ScreenArrival` stays the one owner of a page's entrance; the principles are corrected to say so.
- **M14. Segments, chips, dock and tabs change their icon, colour and label on effects springs**, never at once.
- **M15. A long list costs no more than before the round (Android).** From the 24th place on a row has no arrival, and what is at rest in a row is a plain view. A filter keeps the old list until the new rows are drawn, then those fade in.

## Files shared with other work

- `actions-round` (another session) holds, until it says they are merged: web `src/keys`, `app/setup`, `ui/settings`, `ui/plan`, `app/(app)/plan`; Android `src/keys/screens`, the restore screen in `src/safety`, `ui/setup`, `ui/settings`, and `ui/plan/{ArchivedLinesScreen,GroupActions,LineFields}.tsx`, `ui/plan/plan-actions.ts`. No lane edits those.
- Motion holds Home, Comptes, Ajouter, Activité (both apps) and the rest of Android's Plan, then tells `actions-round` the commit per folder.
- Keep diffs small in every screen file: wrap, don't rewrite or reformat.

## Waves

1. **Shared parts.** `android-base`, `web-base`.
2. **Accueil, Comptes, Ajouter, Activité**, both apps, and Android's Plan.
3. **À venir, Rapports, Clôture, Point, Abonnements**, agreed with `actions-round`.
4. **Web Plan, Réglages, setup, keys**, after `actions-round` merges them.
5. **Integration.** Receipts, catalogue, principles, the web frame probe before and after, the emulator pass, independent review, then the full `pnpm verify`.

Nothing is merged into main, pushed or deployed without the owner's word.

## Found while building

- **Réglages, web (`ui/settings`, after actions-round merges):** the Budget rows come with the first sync and push _Compte Google_ down, so a tap can miss its button (keel-landing, 4c8e2f1e). Reserve their height with a skeleton, then cross-fade; nothing below may move.
- **For the owner, Clôture:** if a sync changes the leftover while _Clôturer_ is being pressed, the close still sends the choice as it was pressed. Lower than the share: refused with an error. Higher: the rest goes to next month. It was so before this round, and motion doesn't change it. The alternative is to stop and show the new amount first.
- **Point, _Plus tard_:** keeps its `confirm`; the principles list finishing the weekly check-in as a CONFIRM moment.
- **Later, `packages/shared`:** Clôture's pot levels (solid, lighter, no goal) are computed twice, in `sharePots` (Android) and `potTileView` (web). One helper beside `pocketLevel` would do.
- **Setup's progress bar (Android)** slides with its step; its highlighter starts from the previous step. Lifting it out of the sliding content (AS11) would pin it while the page scrolls, a change at rest (M2), so it stays.
- **Loading placeholders (web)** in Réglages, the device list and the 12 words now take the exact room of what replaces them. They look slightly different while loading; the pages at rest don't.
- **Restoring from an archive** plays no haptic, in Comptes and in Plan: the principles don't list it.
- **Activité's pocket bar** resizes on a search, as `activity.pocket.filter` says; a sync, another month and reduced motion take the new lengths at once.
- **Pull to refresh (Android), older than this round, not fixed here:** a pull held still before the finger lifts starts no refresh and leaves the sign on screen (emulator: 0 sync requests against 1 for a quick pull). `@expo/ui`'s `RNHostView.settleSheetIfNoFling` sends `dispatchNestedFling(0, 0)` without the pre-fling that Material's `PullToRefreshBox` listens to. The fix is native (a pnpm patch, `@expo/ui` built from source, sheets to test again), so it ships apart.
- **A full load of `/settings` (web)** still moves once, when the page's code takes over the server's HTML: up to 260 px in one frame, 11 to 17 ms here, 0.5 to 0.8 s with each script delayed by 800 ms. The server can't know how many devices and Budget rows this browser last showed. Going to Réglages inside the app never moves. An inline script in `keys/root.tsx` with the page's nonce would fix it (tried, it works); not built, because it adds code to the root that guards the keys for one frame on a reload.
- **A budget line's save can write an older value over a sync's** (older than this round: the same in d81cee0d; to fix apart, web and Android together). Both forms send every field. On Android (`LineEditorScreen.tsx`, read, not run) the form keeps the values it opened with, so a change synced while the form is open is overwritten by any save. On the web (`line-editor.tsx`, reproduced) the form restarts on a sync, so it only happens when the sync lands while the save is on its way. Fix: send only the fields the person changed, with kind, frequency and their dependent fields kept together. Two devices changing the same line without having synced stays last write wins per record (design §7.3).
- **The signed-out pages load code they don't need** (not from this round): /connexion is 301,771 bytes gzip against 275,721 in d81cee0d, /confidentialite 298,098 against 272,576, under their limits. Likely cause, not proved: `apps/web/src/local/react.tsx`, loaded by every page, imports `requireKept` from `@/sync-mode/logic` since d727e046 (Keel), which brings the budget commands with it. /plan is 15,364 bytes heavier (506,519, no limit), partly for the same reason.
- **Kept as they are, decided by the round's coordinator after the paired frame probe (d81cee0d against dafc6b07):**
  - _Synchronisation_ off: the dialog's height follows its content in one frame.
  - /unlock shows about 35 ms of Home's skeleton before its own page.
  - A chart's reader follows the finger, without a movement of its own.
  - What is typed shows at once.
  - A title that follows the text being typed changes with it.
  - The slip behind leaves as the next one rises.
- **Safari's engine** (WebKit 27.2, the build the repo's Playwright expects; no real Safari, no iPhone, no tab left behind): no movement of this round jumps, stays half open or stays on screen. Dialogs, sheets, menus and `<details>` close there without their movement and land at rest: accepted, `overlay` isn't supported there. `plan.spec.ts` stops at line 735 in WebKit, so its later steps never ran there. Older faults, in d81cee0d too, to fix apart:
  - Back with unsaved changes, then _Abandonner_, stays on the page: WebKit refuses `navigation.traverseTo()` to the entry whose step was just cancelled (`ui/pocket/leave-guard.tsx`).
  - A sheet opened with the mouse shows the focus ring and the _Fermer_ tooltip.
  - A click in _Montant_ puts the caret in the text instead of selecting it all.
- **Chromium, at the very bottom of Comptes**, a loan pressed under an open one still slides (246 px) instead of holding its place, much as in d81cee0d; `useBarHold` was meant to stop it.
- **Android, older than this round** (same code or behaviour in d81cee0d), seen on the emulator:
  - Turning sync off with the backup ticked (the default) always fails: `data/local-store/startup.ts` gives `localDataPortOf` no `saveBackup`. _Sauvegarder maintenant_ works.
  - After a refused restore, the ✕ doesn't come back in Android's bar.
  - _Ces mots n'ouvrent pas…_ appears below the visible part, on the words page and on restore.
  - In _Prévoir un projet_, the keyboard hides the _Nom_ field.
  - After setup's last step the page is empty for about 0.9 s, and the reminders question opens over it.
  - With Plan open, changing Android's text size to 200 % cuts the labels under its bar until the app restarts.
- **Android, small and left as they are:**
  - A tab left scrolled around its 24th row and chosen again: the rows above that place fade in over 100 to 150 ms, those below are there at once (M15).
  - As a page opens, a strip of the old one, 15 dp wide, shows at the left edge for about 130 ms. It comes from `react-native-screens`' `default` transition, the system's own, which this round uses instead of `slide_from_right`. Removing it means patching the library or choosing another transition.
  - Home shows its skeleton at once after sign-in, without the 300 ms wait of the other screens; the same rule is in d81cee0d.
  - On Accueil, _Annuler_ on the only ticket: Comptes passed its place by up to 16 px for a frame or two in 2 films of 3. One height shared by the strip and the block would remove it, as a new part.
- **Accueil's tickets, both apps:** on a day with two tickets, when the first leaves the next takes the date at once, so it shows twice for up to 150 ms; _Annuler_ does the reverse.
