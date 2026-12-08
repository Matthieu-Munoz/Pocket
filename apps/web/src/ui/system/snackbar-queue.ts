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
