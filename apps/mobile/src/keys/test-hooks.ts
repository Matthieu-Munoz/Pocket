// A small hook runner for Node tests (the app's tests have no React
// renderer): `useState`, `useRef`, `useEffect`, `useCallback` and
// `useSyncExternalStore` with React's rules that matter to a hook's logic.
// Each render reads the state as it is, effects run after the render in
// order when their dependencies changed (the previous cleanup first), and a
// state change renders again on the next microtask. A test mocks `react`
// with `hooks` and drives the hook with `renderHook`.
//
//   vi.mock("react", async () => (await import("./test-hooks")).hooks);
type Effect = () => undefined | (() => void);

let current: Runner | null = null;

class Runner {
  cells: unknown[] = [];
  deps = new Map<number, readonly unknown[] | undefined>();
  cleanups = new Map<number, () => void>();
  cursor = 0;
  pending: [number, Effect][] = [];
  scheduled = false;
  live = true;

  constructor(readonly hook: () => void) {}

  render(): void {
    if (!this.live) return;
    this.cursor = 0;
    this.pending = [];
    current = this;
    try {
      this.hook();
    } finally {
      current = null;
    }
    for (const [at, effect] of this.pending) {
      this.cleanups.get(at)?.();
      this.cleanups.delete(at);
      const cleanup = effect();
      if (typeof cleanup === "function") this.cleanups.set(at, cleanup);
    }
  }

  schedule(): void {
    if (this.scheduled || !this.live) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      this.render();
    });
  }

  unmount(): void {
    for (const cleanup of this.cleanups.values()) cleanup();
    this.cleanups.clear();
    this.live = false;
  }
}

function runner(): Runner {
  if (!current) throw new Error("test-hooks: a hook called outside a render");
  return current;
}

const changed = (
  before: readonly unknown[] | undefined,
  after: readonly unknown[] | undefined,
) =>
  before === undefined ||
  after === undefined ||
  before.length !== after.length ||
  before.some((value, i) => !Object.is(value, after[i]));

export const hooks = {
  useState<T>(initial: T | (() => T)) {
    const r = runner();
    const at = r.cursor++;
    if (!(at in r.cells)) {
      r.cells[at] =
        typeof initial === "function" ? (initial as () => T)() : initial;
    }
    const set = (next: T | ((previous: T) => T)) => {
      const value =
        typeof next === "function"
          ? (next as (previous: T) => T)(r.cells[at] as T)
          : next;
      if (Object.is(value, r.cells[at])) return;
      r.cells[at] = value;
      r.schedule();
    };
    return [r.cells[at] as T, set] as const;
  },
  useRef<T>(initial: T) {
    const r = runner();
    const at = r.cursor++;
    if (!(at in r.cells)) r.cells[at] = { current: initial };
    return r.cells[at] as { current: T };
  },
  useCallback<T>(fn: T, deps: readonly unknown[]) {
    const r = runner();
    const at = r.cursor++;
    const held = r.cells[at] as { fn: T; deps: readonly unknown[] } | undefined;
    if (!held || changed(held.deps, deps)) r.cells[at] = { fn, deps };
    return (r.cells[at] as { fn: T }).fn;
  },
  useEffect(effect: Effect, deps?: readonly unknown[]) {
    const r = runner();
    const at = r.cursor++;
    if (!r.deps.has(at) || changed(r.deps.get(at), deps)) {
      r.deps.set(at, deps);
      r.pending.push([at, effect]);
    }
  },
  useSyncExternalStore<T>(
    subscribe: (listener: () => void) => () => void,
    snapshot: () => T,
  ) {
    const r = runner();
    const at = r.cursor++;
    if (!(at in r.cells)) {
      subscribe(() => {
        if (!Object.is(snapshot(), r.cells[at])) r.schedule();
      });
    }
    r.cells[at] = snapshot();
    return r.cells[at] as T;
  },
};

/** Renders `hook` once (effects included); `rerender` after the test changes what it reads. */
export function renderHook(hook: () => void) {
  const r = new Runner(hook);
  r.render();
  return {
    rerender: () => r.render(),
    /** Lets promises settle and the renders they cause run. */
    async settle(): Promise<void> {
      for (let i = 0; i < 20; i++) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    },
    unmount: () => r.unmount(),
  };
}
