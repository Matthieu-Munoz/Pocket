// The pairing code as text on the page, for the E2E suite only (design §12:
// development doors are refused in production). The suite's production
// build says so with POCKET_E2E=1, as it does for POCKET_TODAY.
type Env = { NODE_ENV?: string; POCKET_E2E?: string };

export function pairingTestDoor(environment: Env = process.env): boolean {
  return (
    environment.NODE_ENV !== "production" || environment.POCKET_E2E === "1"
  );
}
