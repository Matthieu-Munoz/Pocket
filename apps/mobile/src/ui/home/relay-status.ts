// The relay sync's status as today's screens word it (local-first, Task
// RMT1): what Home's _[n] modifications n’ont pas pu être envoyées._ banner
// counts. Pure.
import type { RelaySyncStatus } from "@/data/local-store";

/** Changes the relay refused, waiting for _Réessayer_; 0 otherwise. */
export function relayFailed(status: RelaySyncStatus): number {
  return status.state === "failed" ? status.outbox : 0;
}
