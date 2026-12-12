// The relay's log (local-first design §9.3): ids, counts, sizes and codes,
// never a blob, a slot's bytes or a request body. Fields are scalars by type,
// so nothing structured can slip into a line.
import "server-only";

export type RelayLogFields = Record<string, string | number | boolean | null>;

/** One line: `[relay] push pocket=… device=… records=2 bytes=192 …`. */
export function relayLog(event: string, fields: RelayLogFields): void {
  const parts = Object.entries(fields).map(([key, value]) => `${key}=${value}`);
  console.info(`[relay] ${event} ${parts.join(" ")}`);
}
