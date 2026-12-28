// What was just done on this phone, kept the moment it happens (onboarding
// design § One slip, on its own screen): a gesture made before its slip was
// ever shown keeps that slip away.
import {
  type Cents,
  type DiscoveryKey,
  discoveryAway,
  discoveryPlanVisit,
  discoveryTried,
  type TriedKey,
} from "@pocket/shared";
import { createMoment } from "../moment";
import { changeDiscovery } from "./device-record";

const moment = createMoment();

/**
 * Whether a gesture is what changes the slips now: made on their own screen,
 * its slip goes down behind the pocket (`home.slips.put-away`).
 */
export const triedNow: () => boolean = moment.now;

export function keepTried(...keys: readonly TriedKey[]): void {
  changeDiscovery((record) => {
    const next = discoveryTried(record, ...keys);
    if (next !== record) moment.note();
    return next;
  });
}

/** One month's amount changed by hand; 0 leaves the line out of the month. */
export function keepMonthChanged(amount: Cents | number): void {
  if (amount !== 0) keepTried("month");
}

export const keepPlanVisit = (): void => changeDiscovery(discoveryPlanVisit);

/** _Compris_ and _Plus tard_, for good on this phone; answers its _Annuler_. */
export function putAway(key: DiscoveryKey): () => void {
  changeDiscovery((record) => discoveryAway(record, key));
  return () =>
    changeDiscovery((record) =>
      record.away.includes(key)
        ? { ...record, away: record.away.filter((k) => k !== key) }
        : record,
    );
}
