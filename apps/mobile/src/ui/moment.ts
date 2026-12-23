// "It has just happened": true from `note()` until the screens have drawn
// what came of it. A timer ends it, not a clock: a timer can't run while
// React renders, so a list that takes long to draw still reads true.

/** The screens draw a change in the task that made it, or just after. */
const DRAWN_MS = 100;

export function createMoment(): { note(): void; now(): boolean } {
  let on = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    note() {
      on = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        on = false;
      }, DRAWN_MS);
    },
    now: () => on,
  };
}
