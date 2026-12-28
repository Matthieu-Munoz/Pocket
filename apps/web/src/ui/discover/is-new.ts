import type { IsoDate, LocalState } from "@pocket/shared";

/**
 * Whether a Pocket may still have a discovery slip, so that its code is worth
 * fetching: set up less than 31 days ago. The shared `discoveryOpen` has the
 * exact days; this one is all that a first load pays for them.
 */
export const isNew = (state: LocalState | null, today: IsoDate): boolean =>
  Date.parse(today) - Date.parse(state?.all("settings")[0]?.setupDoneAt ?? "") <
  2.7e9;
