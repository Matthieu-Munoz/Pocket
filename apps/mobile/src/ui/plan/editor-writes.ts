// How the line editor leaves after a write (fix after wave 3a): it closes as
// soon as the server has the write, and the cache refresh (1 to 3 s on the
// phone) starts once the editor has gone, so its bootstrap, re-render and
// cache write never hold up the close. While the editor stays (a month's
// amount set or deleted), _Montants différents_ shows its own writes at once.
// Pure, with the steps passed in.
import type { Id, LineOverride, MonthKey } from "@pocket/shared";
import { lineOverridesOf } from "./editor-scope";

const noop = () => {};

/**
 * The write, then leave at once; the refresh starts when the editor is gone
 * (`leave` calls `afterGone` then). A failed write rejects to the caller
 * (the editor stays, with its error); a failed refresh is dropped, as before
 * (the cache stays on screen).
 */
export async function writeThenLeave(
  write: () => Promise<unknown>,
  leave: (afterGone: () => void) => void,
  refreshBehind: () => Promise<void>,
): Promise<void> {
  await write();
  leave(() => {
    void refreshBehind().catch(noop);
  });
}

/**
 * What runs once the editor has gone: armed by a leave, fired by the
 * editor's unmount, and run on a later task (`defer`), after the commit that
 * removed the screen. Fires at most once.
 */
export function leaveGate(
  defer: (run: () => void) => void = (run) => setTimeout(run, 0),
) {
  let armed: (() => void) | null = null;
  return {
    arm(run: () => void) {
      armed = run;
    },
    gone() {
      const run = armed;
      armed = null;
      if (run) defer(run);
    },
  };
}

/**
 * A month override this editor wrote: the stored row after a put, `null`
 * after a delete.
 */
export type OverrideEdit = { month: MonthKey; override: LineOverride | null };

/**
 * _Montants différents_: the line's cached overrides with the editor's own
 * writes on top, the latest per month winning, oldest month first. The
 * cache catches up when the refresh lands; until then a deleted month is
 * already gone and a new one already there.
 */
export function overridesWithEdits(
  lineId: Id,
  cached: readonly LineOverride[],
  edits: readonly OverrideEdit[],
): LineOverride[] {
  const byMonth = new Map<MonthKey, LineOverride | null>();
  for (const o of lineOverridesOf(lineId, cached)) byMonth.set(o.month, o);
  for (const edit of edits) byMonth.set(edit.month, edit.override);
  return lineOverridesOf(
    lineId,
    [...byMonth.values()].filter((o): o is LineOverride => o !== null),
  );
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
