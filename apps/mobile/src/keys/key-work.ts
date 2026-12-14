// Key work running on this phone right now: a rotation (_Il a été perdu ou
// volé_, or resumed at launch) or a key that came by pairing moving the store
// under it (`startWithHandover`). Both wipe the store and open it again, and a
// push may be refused as `epoch_stale` between the commit and the switch:
// meanwhile the launch hook (`useKeysRedirect`) reads a phase and a saved
// step that are about to change, so it redirects nowhere until the work ends.
export type KeyWork = {
  busy(): boolean;
  subscribe(listener: () => void): () => void;
  /** Runs `work`, busy until it settles (several may overlap). */
  run<T>(work: () => Promise<T>): Promise<T>;
};

export function createKeyWork(): KeyWork {
  let running = 0;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  return {
    busy: () => running > 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async run(work) {
      running++;
      tell();
      try {
        return await work();
      } finally {
        running--;
        tell();
      }
    },
  };
}

/** This phone's key work (services.ts runs it, the launch hook reads it). */
export const keyWork: KeyWork = createKeyWork();
