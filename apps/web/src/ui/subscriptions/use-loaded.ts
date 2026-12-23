import { useEffect, useRef, useState } from "react";

/**
 * A part fetched after the first paint. Not `lazy`: loaded or not, its first
 * drawing suspends, and React then holds the part back for 300 ms. While it
 * isn't there, each new `ask` (another press) fetches it again; `failed`
 * says that the last one didn't come.
 */
export function useLoaded<T>(
  load: () => Promise<T>,
  ask: unknown,
  failed: (error: unknown) => void,
): T | null {
  const [part, setPart] = useState<{ is: T } | null>(null);
  const tell = useRef(failed);
  tell.current = failed;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `ask` asks again
  useEffect(() => {
    if (part) return;
    let live = true;
    load().then(
      (is) => {
        if (live) setPart({ is });
      },
      (error: unknown) => {
        if (live) tell.current(error);
      },
    );
    return () => {
      live = false;
    };
  }, [part, load, ask]);
  return part?.is ?? null;
}
