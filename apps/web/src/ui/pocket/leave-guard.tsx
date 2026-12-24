"use client";

import { NARROW_NBSP } from "@pocket/shared";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/ui/system/button";
import { backClosesModal, closeTopModal, Dialog } from "@/ui/system/dialog";
import { leavingHref, TraversalGuard } from "./leave-guard-logic";

/** 09-content § Confirmation dialogs: leave with unsaved changes. */
export const LEAVE_TITLE = `Abandonner les modifications${NARROW_NBSP}?`;

type LeaveGuard = {
  setDirty: (id: string, dirty: boolean) => void;
  confirmLeave: (proceed: () => void) => void;
};

const LeaveGuardContext = createContext<LeaveGuard | null>(null);

/**
 * The mounted provider's popstate handler. Window listeners run in the order
 * they were added, and Next's router adds its own in an effect after
 * hydration: had the guard's listener gone in from its own effect, Next
 * would handle Back first (the page changed, and its replaceState reset the
 * guard's base, so the step measured 0). Added when this module loads, before
 * Next's, it can stop the event Next must not see.
 */
let popStateHandler: ((e: PopStateEvent) => void) | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("popstate", (e) => popStateHandler?.(e), true);
}

/**
 * Leaving unsaved changes on the web (patterns § Leaving unsaved changes):
 * while a screen has registered changes (`useLeaveGuard`), every in-app link
 * click, browser back and forward, and any navigation a screen routes through
 * `useConfirmLeave` asks _Abandonner les modifications ?_ first; reload and
 * closing the tab get the browser's own prompt. The browser's Back closes the
 * dialog open over the page instead, asking about what was typed in it as its
 * Escape does. Mounted once, by the navigation shell.
 */
export function LeaveGuardProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const dirty = useRef(new Set<string>());
  const [pending, setPending] = useState<(() => void) | null>(null);
  const isDirty = () => dirty.current.size > 0;

  const confirmLeave = useCallback((proceed: () => void) => {
    if (dirty.current.size === 0) proceed();
    else setPending(() => proceed);
  }, []);

  const guard = useMemo<LeaveGuard>(
    () => ({
      setDirty(id, value) {
        if (value) dirty.current.add(id);
        else dirty.current.delete(id);
        // Saved, started again or gone: nothing is left to ask about.
        if (dirty.current.size === 0) setPending(null);
      },
      confirmLeave,
    }),
    [confirmLeave],
  );

  // Links: caught before Next's Link handler (capture, on window).
  // biome-ignore lint/correctness/useExhaustiveDependencies: isDirty reads a ref
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!isDirty()) return;
      const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>(
        "a[href]",
      );
      const href = link?.getAttribute("href");
      if (!link || !href || "asksItself" in link.dataset) return;
      const to = leavingHref(
        {
          href,
          target: link.getAttribute("target") ?? undefined,
          download: link.hasAttribute("download"),
          button: e.button,
          modified: e.ctrlKey || e.metaKey || e.shiftKey || e.altKey,
          defaultPrevented: e.defaultPrevented,
        },
        window.location.href,
      );
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(() => () => router.push(to));
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  // Browser back and forward. With the Navigation API the step is cancelled
  // before it happens and taken once the owner abandons. Otherwise (no API,
  // or a traversal the browser won't let the page cancel) it is undone at
  // once, the way it went (Next never sees it), and taken again on
  // _Abandonner_.
  // biome-ignore lint/correctness/useExhaustiveDependencies: isDirty reads a ref
  useEffect(() => {
    const nav = "navigation" in window ? window.navigation : undefined;
    const index = () => {
      const i = nav?.currentEntry?.index ?? -1;
      return i < 0 ? null : i;
    };
    const traversal = new TraversalGuard(index(), window.history);
    const onNavigate = (e: NavigateEvent) => {
      const step = {
        navigationType: e.navigationType,
        cancelable: e.cancelable,
        to: e.destination.index,
      };
      const modal = backClosesModal();
      if (!traversal.cancels(step, isDirty(), modal)) return;
      e.preventDefault();
      // `cancels` holds a Forward for unsaved changes only.
      if (modal && step.to < (index() ?? Number.POSITIVE_INFINITY)) {
        closeTopModal();
        return;
      }
      const key = e.destination.key;
      setPending(() => () => {
        // A rejection only says the step was overtaken: nothing to report.
        const step = nav?.traverseTo(key);
        void Promise.allSettled([step?.committed, step?.finished]);
      });
    };
    // Traversals are measured in popstate; pushes and replaces move the base.
    const onEntryChange = (e: NavigationCurrentEntryChangeEvent) => {
      if (e.navigationType !== "traverse") traversal.moved(index());
    };
    const onPopState = (e: PopStateEvent) => {
      const modal = backClosesModal();
      const result = traversal.popped(index(), isDirty(), modal);
      if (result === "pass") return;
      e.stopImmediatePropagation();
      if (result === "swallow") return;
      if (modal && result.back) closeTopModal();
      else setPending(() => result.retake);
    };
    nav?.addEventListener("navigate", onNavigate);
    nav?.addEventListener("currententrychange", onEntryChange);
    popStateHandler = onPopState;
    return () => {
      nav?.removeEventListener("navigate", onNavigate);
      nav?.removeEventListener("currententrychange", onEntryChange);
      if (popStateHandler === onPopState) popStateHandler = null;
    };
  }, []);

  // Reload and closing the tab: the browser's own prompt.
  // biome-ignore lint/correctness/useExhaustiveDependencies: isDirty reads a ref
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty()) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  const proceed = () => {
    const go = pending;
    setPending(null);
    dirty.current.clear();
    go?.();
  };

  return (
    <LeaveGuardContext.Provider value={guard}>
      {children}
      <Dialog
        open={pending !== null}
        alert
        // The browser says it closed a moment later: a question asked since
        // (Back at once after _Continuer_) stays.
        onClose={() => setPending((now) => (now === pending ? null : now))}
        title={LEAVE_TITLE}
        actions={
          <>
            <Button variant="text" onClick={proceed}>
              Abandonner
            </Button>
            <Button variant="text" autoFocus onClick={() => setPending(null)}>
              Continuer l’édition
            </Button>
          </>
        }
      />
    </LeaveGuardContext.Provider>
  );
}

/** A screen with a form registers whether it has changes (patterns § Rules: a value differs from its start). */
export function useLeaveGuard(dirty: boolean): void {
  const guard = useContext(LeaveGuardContext);
  const id = useId();
  useEffect(() => {
    if (!guard) return;
    guard.setDirty(id, dirty);
    return () => guard.setDirty(id, false);
  }, [guard, id, dirty]);
}

/**
 * Runs `proceed` at once without changes, after _Abandonner_ with them: for
 * navigation that isn't a link (router.push from a menu, the month list).
 */
export function useConfirmLeave(): (proceed: () => void) => void {
  const guard = useContext(LeaveGuardContext);
  return guard?.confirmLeave ?? runNow;
}

const runNow = (proceed: () => void) => proceed();
