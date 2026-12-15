"use client";
// The Suspense around a layout's pages (ledger G-27). The browser's key
// (`KeyRoot`) is read per request, so the pages under it stream after the
// prerendered shell, whose links already work. A navigation in between
// changes the pages the layout shows while the server's HTML still holds the
// first one's: React keeps the boundary as it is, then hydrates the new page
// on the old page's HTML. Where the two aren't nested alike (Accueil, then
// Rapports), that mismatch lands on one of the `<Activity>`s Next wraps
// every segment in, and React (19.3, `updateActivityComponent`) makes such
// an Activity its own error boundary: it retries the same mismatch for ever
// and the tab's main thread never comes back. So once the page changes
// before its HTML has been taken over, the boundary gets a new key: React
// drops that HTML and renders the new page itself.
import { useSelectedLayoutSegments } from "next/navigation";
import {
  type ReactNode,
  Suspense,
  useCallback,
  useLayoutEffect,
  useState,
} from "react";

export function StreamedPages({
  fallback,
  children,
}: {
  fallback: ReactNode;
  children: ReactNode;
}) {
  const screen = useSelectedLayoutSegments().join("/");
  const [first] = useState(screen);
  const [html, setHtml] = useState<"waiting" | "taken" | "dropped">("waiting");
  // While rendering, so the new page's render and the new key land together.
  const late = html === "waiting" && screen !== first;
  if (late) setHtml("dropped");
  const onTaken = useCallback(
    () => setHtml((now) => (now === "waiting" ? "taken" : now)),
    [],
  );
  return (
    <Suspense
      key={late || html === "dropped" ? "browser" : "server"}
      fallback={fallback}
    >
      {children}
      <TakenOver onTaken={onTaken} />
    </Suspense>
  );
}

/**
 * Says when the streamed HTML is React's: its boundary hydrated and the
 * document loaded to its end (the stream closed, its scripts run), so
 * nothing the page's own boundaries need to hydrate is still on its way.
 * React then hydrates them by itself before it renders a navigation.
 */
function TakenOver({ onTaken }: { onTaken: () => void }) {
  useLayoutEffect(() => {
    if (document.readyState === "complete") {
      onTaken();
      return;
    }
    window.addEventListener("load", onTaken, { once: true });
    return () => window.removeEventListener("load", onTaken);
  }, [onTaken]);
  return null;
}
