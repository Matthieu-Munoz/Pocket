// The mark of a sync turned off from this browser, and the check a sign-out
// makes of it: the part every page has (turned-off.ts has the rest).
import type { Id } from "@pocket/shared";

/**
 * Sync turned off from this browser, kept per Pocket in `localStorage`
 * until this browser's copy is deleted: the home it named, what the home had
 * pulled (the server's answer; null until it came) and whether this
 * browser's own changes the home may lack went back among the unsent ones
 * (`kept`). Written before the request, so a tab closed in between loses
 * nothing: the gate runs the keep again (`pendingKeep`). The data-home card
 * then says only what is known (_n’ont peut-être pas atteint Pixel 8_).
 */
export type TurnedOffHere = {
  homeId: Id;
  homeLabel: string;
  pulledSeq: number | null;
  kept: boolean;
  /** A mode read started before this failure cannot settle its outcome. */
  interrupted?: true;
  /** A Web Lock covers the lifetime of this provisional request. */
  locked?: true;
};

export const turnedOffKey = (pocketId: Id): string =>
  `pocket.turnedOffHere.${pocketId}`;

export function readTurnedOffHere(
  storage: Pick<Storage, "getItem">,
  pocketId: Id,
): TurnedOffHere | null {
  return parseTurnedOffHere(storage.getItem(turnedOffKey(pocketId)));
}

export function parseTurnedOffHere(raw: string | null): TurnedOffHere | null {
  if (!raw) return null;
  try {
    const mark = JSON.parse(raw) as Partial<TurnedOffHere> | null;
    if (
      !mark ||
      typeof mark.homeId !== "string" ||
      typeof mark.homeLabel !== "string" ||
      typeof mark.kept !== "boolean"
    ) {
      return null;
    }
    return {
      homeId: mark.homeId as Id,
      homeLabel: mark.homeLabel,
      pulledSeq: typeof mark.pulledSeq === "number" ? mark.pulledSeq : null,
      kept: mark.kept,
      ...(mark.interrupted === true && { interrupted: true }),
      ...(mark.locked === true && { locked: true }),
    };
  } catch {
    return null;
  }
}

/** A zero outbox is conclusive only once the keep has finished. */
export function requireKept(pocketId: Id): void {
  const raw = localStorage.getItem(turnedOffKey(pocketId));
  if (raw !== null && parseTurnedOffHere(raw)?.kept !== true)
    throw new Error("sync-mode: keep not yet verified");
}
