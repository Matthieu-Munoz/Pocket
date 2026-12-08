// One snackbar on screen at a time; new ones queue behind it so an earlier
// undo is never lost (system-components § Snackbars).

export type SnackbarAction = { label: string; onAction: () => void };
export type SnackbarInput = { message: string; action?: SnackbarAction };
export type SnackbarItem = SnackbarInput & { id: number };

/** 8 s with an action (undo, _Ouvrir_), 4 s without. */
export function snackbarDuration(item: SnackbarInput): number {
  return item.action ? 8000 : 4000;
}

export class SnackbarQueue {
  private items: SnackbarItem[] = [];
  private nextId = 1;
  private listeners = new Set<() => void>();

  get current(): SnackbarItem | null {
    return this.items[0] ?? null;
  }

  push(input: SnackbarInput): number {
    const id = this.nextId++;
    this.items = [...this.items, { ...input, id }];
    this.emit();
    return id;
  }

  dismiss(id: number): void {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length !== before) this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    for (const listener of this.listeners) listener();
  }
}
