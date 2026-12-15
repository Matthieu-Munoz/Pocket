// The sign-out's _Exporter mes données_ on Android (local-only's plain
// export), with the changes a stopped copy set aside never sent (Phase 7,
// sync-pass Y1). The sign-out counts those changes (`unsentCount`); before,
// the export held only the open store's budget, so the file the person
// saved before signing out lacked what the count promised. Now each record
// is the newest of the budget's version and the unsent one (the aside's
// rows, sealed again under the phone's key when it was set aside).
// Pure; startup.ts saves it.
import { compareHlc, type LocalRecord } from "@pocket/shared";

/** The budget's records with the unsent versions that are newer, and the unsent records it lacks. */
export function withUnsent(
  records: readonly LocalRecord[],
  unsent: readonly LocalRecord[],
): LocalRecord[] {
  if (unsent.length === 0) return [...records];
  const byKey = new Map<string, LocalRecord>();
  for (const r of records) byKey.set(`${r.kind}:${r.id}`, r);
  for (const r of unsent) {
    const k = `${r.kind}:${r.id}`;
    const held = byKey.get(k);
    if (!held || compareHlc(held.hlc, r.hlc) < 0) byKey.set(k, r);
  }
  return [...byKey.values()];
}
