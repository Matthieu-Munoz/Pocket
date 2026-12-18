// A primary button that acts once per tap that lands (ledger R2). The store
// refuses a move's id sent twice, but other writes have no such id, and a
// caller's `saving` state is only seen on its next render: two quick taps
// both read it false and both saved. The guard holds from the first tap
// until the screen has rendered again; by then the caller's `loading` is up
// (the button refuses taps while it is), or the tap was refused by
// validation and may come again.

export type PressGuard = {
  /** Runs `action` unless a tap is held or `loading`; true when it ran. */
  press(action: () => void, opts?: { loading?: boolean }): boolean;
  /** The screen rendered after the tap: the next one may act. */
  rendered(): void;
};

export function pressOnce(): PressGuard {
  let held = false;
  return {
    press(action, opts = {}) {
      if (held || opts.loading) return false;
      held = true;
      action();
      return true;
    },
    rendered() {
      held = false;
    },
  };
}
