// When the reminders are scheduled again (Phase 6 plan, Task N2; patterns.md
// § Scheduling): at launch once the channels exist, after each data change
// (a sync or a local save, a reminder changed in _Réglages_ among them) and
// each return to the foreground, once the permission has been read again
// (it may have been changed in Android's settings meanwhile). Pure: the
// phone's pieces come in, so the wiring is tested without React or Android.

export type ReminderWiring = {
  presentInForeground: () => void;
  ensureChannels: () => Promise<void>;
  refreshPermission: () => Promise<unknown>;
  reschedule: () => Promise<void>;
  /** The data layer's change event (a sync, a local save). */
  onDataChange: (listener: () => void) => unknown;
  /** AppState's `change` event. */
  onAppState: (listener: (state: string) => void) => unknown;
};

export function wireReminders(w: ReminderWiring): void {
  w.presentInForeground();
  w.refreshPermission().catch(() => {});
  w.ensureChannels()
    .catch(() => {})
    .then(() => w.reschedule());
  w.onDataChange(() => void w.reschedule());
  w.onAppState((state) => {
    if (state !== "active") return;
    void w
      .refreshPermission()
      .catch(() => {})
      .then(() => w.reschedule());
  });
}
