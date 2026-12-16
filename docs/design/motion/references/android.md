# Android implementation references

Follow [Expo instructions](../../../../apps/mobile/AGENTS.md) before touching mobile APIs. Use [springFor and springLayout](../../../../apps/mobile/src/ui/motion.ts) and [their tests](../../../../apps/mobile/src/ui/motion.test.ts). Mass is one. A layout builder's dampingRatio mode is not the physical spring. Use the existing [reduced motion hook](../../../../apps/mobile/src/ui/system/useReducedMotion.ts) throughout the session.

- [Pressable](../../../../apps/mobile/src/ui/system/Pressable.tsx) and [PressBase](../../../../apps/mobile/src/ui/system/PressBase.tsx) keep list scrolling separate from tap feedback. In scroll containers delay feedback 100 ms or until an earlier genuine release. Movement beyond 8 dp cancels. No scroll haptic, activation or latched press.
- [SwipeAction](../../../../apps/mobile/src/ui/activity/SwipeRow.tsx) and [gesture decisions](../../../../apps/mobile/src/ui/activity/swipe-gesture.ts) own thresholds. Preserve the opposite crossing cues and accessible actions.
- [HomePages](../../../../apps/mobile/src/ui/home/HomePages.tsx) pages only the account strip. Use the adjustable action, stable account ID and existing scroll container. Keep budget, spending list and focus order stable.
- Native sheets, permission prompts, [time](../../../../apps/mobile/src/notifications/TimeDialog.tsx), [date](../../../../apps/mobile/src/ui/system/DateField.tsx), refresh, authentication and file choosers own their presentation. System Back is enabled. Verify commit, cancel, locked state and unsaved guards in the actual stack.
- [Splash](../../../../apps/mobile/src/ui/splash/AnimatedSplash.tsx) holds the open pocket under reduced motion. Skip the Add shortcut. The full first drop takes 950 ms and repeats only while waiting, on the 2.2 s timeline. Finish within the documented 200 ms settle. Do not replay arrival on refresh.

Use `pocket:///kit` on the dev build. Exercise the affected tests with `pnpm --filter @pocket/mobile exec vitest run <path>`. Inspect real device feedback before marking a haptic verified.
