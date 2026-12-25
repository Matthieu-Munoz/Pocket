// The 12 words opened the budget here, under a page that may still show a
// pairing code: that code has nothing left to bring.
const listeners = new Set<() => void>();

export function joinedWithWords(): void {
  for (const listener of listeners) listener();
}

export function onJoinedWithWords(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
