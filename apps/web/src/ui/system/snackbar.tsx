"use client";

import { motion } from "@pocket/tokens";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type SnackbarAction,
  SnackbarClock,
  type SnackbarItem,
  SnackbarQueue,
} from "./snackbar-queue";

type SnackbarApi = {
  show(message: string, action?: SnackbarAction): void;
};

const SnackbarContext = createContext<SnackbarApi | null>(null);

/** Shows short confirmations with at most one action (_Ligne archivée_ + _Annuler_). */
export function useSnackbar(): SnackbarApi {
  const api = useContext(SnackbarContext);
  if (!api) throw new Error("useSnackbar needs a SnackbarProvider");
  return api;
}

export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [queue] = useState(() => new SnackbarQueue());
  const subscribe = useCallback(
    (listener: () => void) => queue.subscribe(listener),
    [queue],
  );
  const current = useSyncExternalStore(
    subscribe,
    () => queue.current,
    () => null,
  );
  const leaving = useSyncExternalStore(
    subscribe,
    () => queue.leaving,
    () => null,
  );
  const api = useMemo<SnackbarApi>(
    () => ({ show: (message, action) => queue.push({ message, action }) }),
    [queue],
  );
  return (
    <SnackbarContext value={api}>
      {children}
      {/* After the main content in DOM order, so Tab reaches the action from
          the end of the page. The leaving snackbar and the new one share one
          grid cell: the new one replaces it while it fades out. Below
          600px it sits space.2 above the dock, or above the back-to-now
          accessory while it shows (bars spec § Back-to-now accessory). */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(2)+var(--dock-lift))] max-medium:[:root:has([data-back-to-now])_&]:bottom-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(3)+var(--spacing-month-capsule)+--spacing(2)+var(--dock-lift))] z-40 grid justify-items-center medium:start-[calc(var(--spacing-navigation-rail)+1.5rem)] medium:bottom-6 medium:justify-items-start expanded:start-[calc(var(--spacing-web-sidebar)+1.5rem)] [&>*]:col-start-1 [&>*]:row-start-1"
      >
        {leaving ? (
          <Snackbar
            key={leaving.id}
            item={leaving}
            leaving
            onDone={() => queue.finishLeaving(leaving.id)}
          />
        ) : null}
        {current ? (
          <Snackbar
            key={current.id}
            item={current}
            onDone={() => queue.dismiss(current.id)}
          />
        ) : null}
      </div>
    </SnackbarContext>
  );
}

/**
 * While a snackbar shows, its height + space.2 goes to `--snackbar-lift` on
 * <html>, for anything floating that must rise over it. (Below 600px the
 * snackbar itself sits above the dock, so nothing reads it there now.)
 */
function useSnackbarLift(ref: RefObject<HTMLDivElement | null>, on: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty(
        "--snackbar-lift",
        `calc(${el.offsetHeight}px + 0.5rem)`,
      );
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--snackbar-lift");
    };
  }, [ref, on]);
}

/** The action's 40px pill; its target grows to 48px on touch (10-accessibility § Touch and pointer). */
export const snackbarActionClasses =
  "state-layer touch-target h-button shrink-0 rounded-full px-3 text-label-large text-inverse-primary focus-visible:outline-inverse-primary";

function Snackbar({
  item,
  leaving = false,
  onDone,
}: {
  item: SnackbarItem;
  leaving?: boolean;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  // The current snackbar keeps its instance (same key) when it becomes the
  // leaving one, so its fade can run: the clock then restarts at the exit
  // duration.
  const [clock] = useState(
    () => new SnackbarClock(item, leaving, motion.web.exit.duration),
  );
  useSnackbarLift(ref, !leaving);

  useEffect(() => {
    if (paused && !leaving) return;
    const timer = setTimeout(onDone, clock.start(Date.now(), leaving));
    return () => {
      clearTimeout(timer);
      clock.stop(Date.now());
    };
  }, [clock, paused, leaving, onDone]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pausing the timer on hover is not an interaction (WCAG 2.2.1)
    <div
      ref={ref}
      data-leaving={leaving || undefined}
      inert={leaving}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pocket-snackbar pointer-events-auto flex min-h-snackbar-one-line w-full max-w-snackbar-max-width items-center gap-2 rounded-small bg-inverse-surface ps-4 pe-2 py-1 text-body-medium text-inverse-on-surface shadow-level3 medium:w-auto data-leaving:pointer-events-none"
    >
      {/* Two lines and 60 characters are a copy limit (09-content), not a
          clamp: text spacing overrides must not cut it (WCAG 1.4.12). */}
      <p className="flex-1 py-2">{item.message}</p>
      {item.action ? (
        <button
          type="button"
          className={snackbarActionClasses}
          onClick={() => {
            item.action?.onAction();
            onDone();
          }}
        >
          {item.action.label}
        </button>
      ) : null}
    </div>
  );
}
