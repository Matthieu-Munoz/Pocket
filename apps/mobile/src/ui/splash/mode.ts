// Whether the app opens on the animated splash (rebrand spec § The animated
// splash). Android only; the Add shortcut skips it so the keypad keeps its
// 1.5 s budget; reduced motion shows the closed mark still.

export type SplashMode = "animate" | "still" | "skip";

/** Paths that open Add (patterns.md uses `ajouter`, 11-platforms.md `add`). */
const ADD_PATHS = new Set(["ajouter", "add"]);

/** The first path segment of a deep link: `pocket://ajouter` and `pocket:///ajouter?x` → "ajouter". */
function firstSegment(url: string): string {
  const rest = url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  return (rest.split(/[?#]/)[0] ?? "").replace(/^\/+/, "").split("/")[0] ?? "";
}

export function splashMode(i: {
  platform: string;
  initialUrl: string | null;
  reducedMotion: boolean;
}): SplashMode {
  if (i.platform !== "android") return "skip";
  if (i.initialUrl && ADD_PATHS.has(firstSegment(i.initialUrl).toLowerCase()))
    return "skip";
  return i.reducedMotion ? "still" : "animate";
}
