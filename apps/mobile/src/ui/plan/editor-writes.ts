// How the line editor leaves after a write (fix after wave 3a): it closes as
// soon as the server has the write, and the cache refresh (1 to 3 s on the
// phone) finishes behind it. Pure, with the steps passed in.

const noop = () => {};

/**
 * The write, then leave at once, then the refresh behind. A failed write
 * rejects to the caller (the editor stays, with its error); a failed refresh
 * is dropped, as before (the cache stays on screen).
 */
export async function writeThenLeave(
  write: () => Promise<unknown>,
  leave: () => void,
  refreshBehind: () => Promise<void>,
): Promise<void> {
  await write();
  leave();
  void refreshBehind().catch(noop);
}

/**
 * A refresh that never shares one already running from here: the store's
 * `refresh()` hands back the fetch in flight, which may predate an undo sent
 * meanwhile (archive, close, _Annuler_ at once). Each call waits for the
 * previous one from here, then asks for its own.
 */
export function makeRefreshBehind(
  refresh: () => Promise<void>,
): () => Promise<void> {
  let last: Promise<void> | null = null;
  return () => {
    const before = last;
    const run = before ? before.catch(noop).then(refresh) : refresh();
    last = run;
    run.catch(noop).finally(() => {
      if (last === run) last = null;
    });
    return run;
  };
}
