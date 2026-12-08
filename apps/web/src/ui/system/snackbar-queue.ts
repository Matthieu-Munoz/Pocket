// One snackbar at a time, and a new one replaces the current one
// (system-components § Snackbars, R2). A replaced snackbar that offered
// _Annuler_ simply goes: its change stands (patterns § Undo). The replaced or
// dismissed snackbar stays as `leaving` until its exit fade is over.

export type SnackbarAction = { label: string; onAction: () => void };
export type SnackbarInput = { message: string; action?: SnackbarAction };
export type SnackbarItem = SnackbarInput & { id: number };

/** 8 s with an action (undo, _Ouvrir_), 4 s without. */
export function snackbarDuration(item: SnackbarInput): number {
  return item.action ? 8000 : 4000;
}

export class SnackbarQueue {
  current: SnackbarItem | null = null;
  leaving: SnackbarItem | null = null;
  private nextId = 1;
  private listeners = new Set<() => void>();

  push(input: SnackbarInput): number {
    const id = this.nextId++;
    if (this.current) this.leaving = this.current;
    this.current = { ...input, id };
    this.emit();
    return id;
  }

  /** The snackbar timed out, or its action was used. */
  dismiss(id: number): void {
    if (this.current?.id !== id) return;
    this.leaving = this.current;
    this.current = null;
    this.emit();
  }

  /** The leaving snackbar's exit is over. */
  finishLeaving(id: number): void {
    if (this.leaving?.id !== id) return;
    this.leaving = null;
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}

/**
 * A snackbar's time left in its phase: shown (snackbarDuration), then leaving
 * (the exit fade). The same component instance goes from one phase to the
 * other, so the clock restarts with the exit duration when `leaving` flips;
 * within a phase, a pause (hover, focus, a re-render) keeps what was left.
 */
export class SnackbarClock {
  private leaving: boolean;
  private left: number;
  private startedAt: number | null = null;

  constructor(
    private readonly item: SnackbarInput,
    leaving: boolean,
    private readonly exitDuration: number,
  ) {
    this.leaving = leaving;
    this.left = this.full();
  }

  /** Starts counting at `now`; returns the ms until the phase ends. */
  start(now: number, leaving: boolean): number {
    if (leaving !== this.leaving) {
      this.leaving = leaving;
      this.left = this.full();
    }
    this.startedAt = now;
    return Math.max(0, this.left);
  }

  /** Stops counting at `now`, keeping the time left. */
  stop(now: number): void {
    if (this.startedAt === null) return;
    this.left -= now - this.startedAt;
    this.startedAt = null;
  }

  private full(): number {
    return this.leaving ? this.exitDuration : snackbarDuration(this.item);
  }
}
