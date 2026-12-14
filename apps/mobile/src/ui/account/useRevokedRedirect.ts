// A 401 `device_revoked` (devices.md § This phone revoked): this phone was
// removed from the Pocket, so it goes to /revoked once, instead of the
// expired session's banner. Its budget stays until it signs out.
import { router } from "expo-router";
import { useEffect } from "react";
import { revokedRoute, type SessionState } from "@/data/auth";

export function useRevokedRedirect(session: SessionState): void {
  const to = revokedRoute(session);
  useEffect(() => {
    if (to) router.replace(to as never);
  }, [to]);
}
