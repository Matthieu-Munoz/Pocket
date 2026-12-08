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
import { Dialog } from "@/ui/system/dialog";
import { leavingHref, TraversalGuard } from "./leave-guard-logic";

/** 09-content § Confirmation dialogs: leave with unsaved changes. */
export const LEAVE_TITLE = `Abandonner les modifications${NARROW_NBSP}?`;

type LeaveGuard = {
  setDirty: (id: string, dirty: boolean) => void;
  confirmLeave: (proceed: () => void) => void;
};

const LeaveGuardContext = createContext<LeaveGuard | null>(null);

/**
 * Leaving unsaved changes on the web (patterns § Leaving unsaved changes):
 * while a screen has registered changes (`useLeaveGuard`), every in-app link
 * click, browser back and forward, and any navigation a screen routes through
 * `useConfirmLeave` asks _Abandonner les modifications ?_ first; reload and
 * closing the tab get the browser's own prompt. Mounted once, by the
 * navigation shell.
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
      const link = (e.target as Element | null)?.closest?.("a[href]");
      const href = link?.getAttribute("href");
      if (!link || !href) return;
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

  // Browser back and forward: the history step is undone at once, the way it
  // went (Next never sees it), and taken again if the owner abandons.
  // biome-ignore lint/correctness/useExhaustiveDependencies: isDirty reads a ref
  useEffect(() => {
    const nav = "navigation" in window ? window.navigation : undefined;
    const index = () => {
      const i = nav?.currentEntry?.index ?? -1;
      return i < 0 ? null : i;
    };
    const traversal = new TraversalGuard(index(), window.history);
    // Traversals are measured in popstate; pushes and replaces move the base.
    const onEntryChange = (e: NavigationCurrentEntryChangeEvent) => {
      if (e.navigationType !== "traverse") traversal.moved(index());
    };
    const onPopState = (e: PopStateEvent) => {
      const result = traversal.popped(index(), isDirty());
      if (result === "pass") return;
      e.stopImmediatePropagation();
      if (result !== "swallow") setPending(() => result.retake);
    };
    nav?.addEventListener("currententrychange", onEntryChange);
    window.addEventListener("popstate", onPopState, true);
    return () => {
      nav?.removeEventListener("currententrychange", onEntryChange);
      window.removeEventListener("popstate", onPopState, true);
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
        onClose={() => setPending(null)}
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
