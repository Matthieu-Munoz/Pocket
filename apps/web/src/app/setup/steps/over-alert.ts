// Setup step 3's alert when pots are over a balance (setup.md § Step 3,
// decided at the merge of 7b; ledger WF-1): Continuer stays enabled, and
// each press announces the sentence for the state it was pressed on. An
// edit afterwards changes the state, so the alert waits for the next
// Continuer instead of speaking on its own; the pending timer goes with
// the step.

/** The over sentences, as one key: what a press was told about. */
export function overKey(checks: readonly { over: boolean; text: string }[]) {
  return checks.map((c) => (c.over ? c.text : "")).join("\n");
}

/** Emptied, then filled after this: a second press is announced again. */
const REFILL_MS = 100;

export function createOverAlert(changed: () => void) {
  let toldFor: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    /** Continuer, pots over a balance: say `key`'s sentences. */
    press(key: string) {
      clearTimeout(timer);
      toldFor = null;
      changed();
      timer = setTimeout(() => {
        toldFor = key;
        changed();
      }, REFILL_MS);
    },
    /** Whether the alert says the state `key`. */
    told(key: string) {
      return toldFor === key;
    },
    dispose() {
      clearTimeout(timer);
    },
  };
}
