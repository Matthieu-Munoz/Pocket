// − and + held down: the first step comes after the long-press delay, then
// one every 150 ms until the finger lifts or there is nowhere left to go.
export const HOLD_MS = 500;
export const REPEAT_MS = 150;

export class HoldRepeat {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private repeating = false;
  private held = false;

  constructor(
    /** One step; false when there is none left. */
    private readonly step: () => boolean,
    private readonly onRepeat: (repeating: boolean) => void,
  ) {}

  start() {
    this.stop();
    this.held = false;
    this.timer = setTimeout(() => {
      this.held = true;
      this.repeating = true;
      this.onRepeat(true);
      this.next();
    }, HOLD_MS);
  }

  private next() {
    if (!this.step()) this.stop();
    else this.timer = setTimeout(() => this.next(), REPEAT_MS);
  }

  stop() {
    clearTimeout(this.timer);
    if (!this.repeating) return;
    this.repeating = false;
    this.onRepeat(false);
  }

  /** Whether the click that follows ends a hold: it steps no further. */
  endsHold() {
    const { held } = this;
    this.held = false;
    return held;
  }
}
