# XV todo (from X1 Android reviews)

- AmountEntry `negative` flag (ui/objects) so Point's Non, corriger shows/speaks sign; decide switch vs Changer de signe key (09-content lists both) — check web parity
- Screen.tsx back label: Rapports arrow 'Retour au plan' (REPORTS_COPY.back unused)
- ReportsScreen seeOperations: all-months → which month for Activité (spec: that month while one is read; else current?)
- reports-model panelRows / ReportsUnplanned own rounding → use euroAverage
- ReportsBars 80dp amount column with cents while month read — device check
- docs/design/screens/reports.md:9 Android = view of Plan tab (?view=reports), not pushed
- Hors plan bar + habit opening: no device capture
- CloseScreen validateBills: bill without account → continue (neither validated nor skipped); 2nd validateDue failure leaves first, no Annuler
- CloseScreen potsOf filters archived pots → closed month leftover to archived pot shows 'Gardé pour décembre'
- CheckInScreen store failure: bare <StoreFailed/> without Screen/close
- CheckInParts Ranger tiles / pot radios built in-screen RingPressable; borrowed timing tokens
- HomeContent.tsx receipt reason/evidence describe pre-fix reveal
- what-rows.ts withEmoji subtitle order differs from rowOf
- Unfold.onOpened has no own test
- Device recapture: reduced motion Courses last line; line editor Icône row font 1.0/2.0
- motion:record replaces ids → tooling: merge or impact check (question)

# XV todo (from X1 web reviews)

- IMPORTANT close-screen.tsx: Clôturer's leftover slip drop cut when CloseRoute swaps to ClosedSummary on commit → keep open screen until drop finishes
- close.json / check-in.json gaps still say 'Not built to the lock yet'
- close all(): partial failure leaves some bills validated, no undo
- checkin-screen.tsx: checkIn.done from effect when slips empty (incl. arrival); undo last answer doesn't reopen; done-after-fall static stroke
- Point rows' rowAvatar shows op emoji instead of line icon (rows.ts change by misc) — check Clôture/Point tiles use lineIcon (home-line-row deleted)
- reports e2e figures vs lock (Prévoir 450 vs 440, 132,35 vs 142,35; novembre 12 € after close) — decide: fix seed or lock
- reports-view from(): old line reads 'dès janvier'; base amount ignores override
- reports-pocket MonthReader duplicate of ahead.pocket.read (threshold 6 vs 5, End/Escape) → reuse
- reports-view local euroAverage → shared
- compact-width /ahead/year at 200% flaky: settled() during navigation (seen 5x)
- Home reveal: no tests for interrupt rule / SpendingBars wiring / 400ms fallback
- line-editor ICON_INHERIT placement; 'Icône'/'Celle du groupe' into 09-content
- add-sans-nom-picker.png shot taken mid-entry
- shared contracts: export lineIcon from shared ui index (delete web copy line-icon.ts); spending-bars.ts/tickets.ts use lineIcon (drop ownIcon swap in home-objects.ts; Android Home bars too); dueBodyText/stopAll to plural(); KNOWN words-guard entries
- docs: 07-iconography L208, plan.md Icône row, 09-content Celle du groupe, À venir spec stacked <300px (supersedes D12)
- question: <300px month track full width vs strip column
