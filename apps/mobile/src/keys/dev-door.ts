// `pocket://dev/pair?payload=…` (pairing.md, local-first plan, Task KX2): a
// dev build approves the pairing code given in the link, as if the camera
// had read it, so the E2E and the emulator can pair without pointing a
// camera at a screen. `?code=` (the lane's first name for it) still works.
// A release build has no such page (dev/pages.ts) and no code goes through.
import { isPocketCode } from "@pocket/shared";

type Param = string | string[] | undefined;

export function devPairCode(
  dev: boolean,
  params: { payload?: Param; code?: Param },
): string | null {
  if (!dev) return null;
  const given = params.payload ?? params.code;
  if (typeof given !== "string") return null;
  return isPocketCode(given) ? given : null;
}
