// Whether the phone is connected, for the screens whose writes are online
// only (setup, Plan: patterns § Offline and sync). The same rule as the
// queue's (`isOnline`: an unknown state counts as connected; a failed write
// then says why).
import { ApiError, ERROR_MESSAGES } from "@pocket/shared";
import { useNetworkState } from "expo-network";
import { isOnline } from "@/data/network";

export function useOnline(): boolean {
  return isOnline(useNetworkState());
}

/** A failed write's message: the server's own words, or _Le serveur ne répond pas…_. */
export function writeErrorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
}
