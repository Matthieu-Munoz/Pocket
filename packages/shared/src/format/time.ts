// The time of day in Paris, the zone Pocket keeps every day in
// (`POCKET_TIME_ZONE`): _09:40_, _21:14_. Intl with the zone named, so a
// phone's own zone or locale never changes it.
import { POCKET_TIME_ZONE } from "../domain/primitives";

/** _09:40_: hours and minutes in Paris, 24-hour. */
export function parisTime(at: Date | string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(typeof at === "string" ? new Date(at) : at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("hour")}:${get("minute")}`;
}
