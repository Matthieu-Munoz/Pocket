// `pocket://dev/pair?code=…` (local-first plan, Task KX2): a dev build
// approves a pairing code given in the link, as if the camera had read it,
// so the E2E and the emulator can pair without pointing a camera at a
// screen. A release build refuses it: the route redirects home and no code
// goes through.
import { isPocketCode } from "@pocket/shared";

export function devPairCode(
  dev: boolean,
  code: string | string[] | undefined,
): string | null {
  if (!dev || typeof code !== "string") return null;
  return isPocketCode(code) ? code : null;
}
