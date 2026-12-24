// Who keeps Pocket's window out of screenshots and the recents thumbnail
// (`FLAG_SECURE`): the app lock (lock-model.ts), and the page of the 12
// words for as long as it is there. The window has one flag, so it is
// cleared only when neither asks for it: a lock that opens over the words
// doesn't uncover them.
export type SecureWindow = {
  /** The app lock's say. */
  lock(on: boolean): Promise<void>;
  /** A page's, until `release` (twice is once); `ready` once the window is secured. */
  hold(): { ready: Promise<void>; release: () => void };
};

export function createSecureWindow(
  apply: (on: boolean) => Promise<void>,
): SecureWindow {
  let locked = false;
  let holds = 0;
  const tell = () => apply(locked || holds > 0);
  return {
    lock(on) {
      locked = on;
      return tell();
    },
    hold() {
      holds++;
      let held = true;
      return {
        ready: tell(),
        release: () => {
          if (!held) return;
          held = false;
          holds--;
          void tell();
        },
      };
    },
  };
}
