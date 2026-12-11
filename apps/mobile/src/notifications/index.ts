// Local notifications (Phase 6, lane notifications). Stubs from wave K so the
// 6b lanes compile against each other; the notifications lane replaces them.

/** _Réglages_' _Rappels_ block on Android. Renders nothing until the lane lands. */
export function RemindersSection(): null {
  return null;
}

/** Schedules the reminders and routes notification taps. A no-op until the lane lands. */
export function useNotificationsBootstrap(): void {}
