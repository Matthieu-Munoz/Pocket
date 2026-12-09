// What "online" means for the queue (plan 2026-12-09, Decisions: online means
// connected). The phone sends when the network says it is connected, and the
// server's answer decides the rest. `isInternetReachable` isn't consulted:
// Android's "validated" flag is false on many working VPNs and private-DNS
// setups, which kept the queue from ever sending. An unknown state counts as
// connected (a failed send then says offline).
import type { NetworkState } from "expo-network";

export function isOnline(state: NetworkState): boolean {
  return state.isConnected !== false;
}
