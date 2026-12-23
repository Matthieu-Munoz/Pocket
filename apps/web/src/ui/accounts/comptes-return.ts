import { useRouter } from "next/navigation";
import { type MouseEvent, useLayoutEffect, useRef } from "react";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { sharedAxis } from "@/ui/system/shared-axis";

type Entry = {
  from: string;
  to: string;
  scroll: number;
  inside: number;
  inDetail: boolean;
};
/** One tab only. Do not retain amounts, names or ledger rows in history.
 * A savings detail can itself be the source of a pot link. */
export class ComptesReturns {
  private trail: Entry[] = [];
  leave(entry: Entry) {
    if (this.trail.at(-1)?.to !== entry.from) this.trail = [];
    this.trail.push(entry);
  }
  enter(url: string, traversal: boolean) {
    const entry = this.trail.at(-1);
    if (!entry) return null;
    if (traversal && entry.from === url) {
      this.trail.pop();
      return { kind: "return" as const, entry };
    }
    if (entry.to === url) return { kind: "forward" as const, entry };
    this.trail = [];
    return null;
  }
  hasSource(url: string) {
    return this.trail.at(-1)?.to === url;
  }
}

const returns = new ComptesReturns();
const address = (url: URL | Location) => url.pathname + url.search + url.hash;

export function useComptesReturn(detail: boolean, headingId: string) {
  const root = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const router = useRouter();
  function remember(event: MouseEvent) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return;
    const link =
      event.target instanceof Element ? event.target.closest("a") : null;
    if (!link || link.target || link.origin !== location.origin) return;
    const from = address(location);
    const to = address(new URL(link.href));
    if (to === from) return;
    returns.leave({
      from,
      to,
      scroll: window.scrollY,
      inside: pane.current?.scrollTop ?? 0,
      inDetail: !!pane.current?.contains(link),
    });
  }
  // A detail opened from here comes in from the end (06-motion § Transitions
  // between screens); beside its list, the pane alone fades. Read before
  // `enter` below takes the entry.
  useLayoutEffect(() => {
    if (!detail || !pane.current || !returns.hasSource(address(location)))
      return;
    const wide = window.matchMedia("(min-width:1200px)").matches;
    return sharedAxis(pane.current, wide ? 0 : 1);
  }, [detail]);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const el = root.current;
      if (!el) return;
      const visit = returns.enter(address(location), cameBack());
      const wide = window.matchMedia("(min-width:1200px)").matches;
      if (visit?.kind === "return") {
        const { to, inDetail, scroll, inside } = visit.entry;
        const target = [
          ...el.querySelectorAll<HTMLAnchorElement>("a[href]"),
        ].find(
          (a) =>
            address(new URL(a.href)) === to &&
            !!pane.current?.contains(a) === inDetail,
        );
        if (target?.getClientRects().length) {
          window.scrollTo({ top: scroll, behavior: "instant" });
          if (pane.current) pane.current.scrollTop = inside;
          target.focus({ preventScroll: true });
          return;
        }
      }
      if (detail) {
        if (wide && visit)
          window.scrollTo({ top: visit.entry.scroll, behavior: "instant" });
        document.getElementById(headingId)?.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [detail, headingId]);
  const back = () => {
    if (returns.hasSource(address(location))) router.back();
    else router.replace("/accounts");
  };
  return { root, pane, remember, back };
}
