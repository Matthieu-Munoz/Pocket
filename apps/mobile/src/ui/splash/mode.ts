// Whether the app opens on the animated splash (rebrand spec § The animated
// splash). Android only; the Add shortcut (`pocket://ajouter`, R25) skips it
// so the keypad keeps its 1.5 s budget; reduced motion shows the closed mark
// still.
import { isAddLink } from "../add/deep-link";

export type SplashMode = "animate" | "still" | "skip";

export function splashMode(i: {
  platform: string;
  initialUrl: string | null;
  reducedMotion: boolean;
}): SplashMode {
  if (i.platform !== "android") return "skip";
  if (isAddLink(i.initialUrl)) return "skip";
  return i.reducedMotion ? "still" : "animate";
}
