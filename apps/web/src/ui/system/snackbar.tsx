"use client";

import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { clockValue } from "@/ui/system/motion-clock";
import {
  type SnackbarAction,
  SnackbarClock,
  type SnackbarItem,
  SnackbarQueue,
} from "./snackbar-queue";

type SnackbarApi = {
  show(message: string, action?: SnackbarAction): void;
  /** The one on screen goes: what it offered to undo stands from now on. */
  dismiss(): void;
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
  // The dock and the live region are siblings. Reserve the actual height
  // of the message, including wrapped text and its exit, for dock hints.
  const slot = useRef<HTMLDivElement>(null);
  /** Where the focus was before it came to an action. */
  const from = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const host = slot.current;
    if (!host) return;
    const style = document.documentElement.style;
    const reserve = () => {
      if (host.offsetHeight) {
        style.setProperty("--snack-height", `${host.offsetHeight}px`);
      } else {
        style.removeProperty("--snack-height");
      }
    };
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(host);
    return () => {
      observer.disconnect();
      style.removeProperty("--snack-height");
    };
  }, []);
  const api = useMemo<SnackbarApi>(
    () => ({
      show: (message, action) => {
        const held = document.activeElement;
        // Shown from an action itself: what came before it still stands.
        if (!slot.current?.contains(held)) from.current = held;
        queue.push({ message, action });
      },
      dismiss: () => {
        if (queue.current) queue.dismiss(queue.current.id);
      },
    }),
    [queue],
  );
  return (
    <SnackbarContext value={api}>
      {children}
      {/* After the main content in DOM order, so Tab reaches the action from
          the end of the page. The leaving snackbar and the new one share one
          grid cell: the new one replaces it while it fades out. Below
          600px it sits space.2 above the dock, or above the back-to-now
          accessory while it shows (bars spec § Back-to-now accessory); at
          every width above a bar pinned to the window's foot
          (`usePinnedBar`). */}
      <div
        ref={slot}
        role="status"
        aria-live="polite"
        onFocus={({ relatedTarget }) => {
          if (relatedTarget && !slot.current?.contains(relatedTarget))
            from.current = relatedTarget;
        }}
        className="pocket-snacks pointer-events-none fixed inset-x-4 bottom-[max(calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(2)+var(--dock-lift)),calc(var(--pinned-bar,0px)+--spacing(2)))] z-(--z-snackbar) grid justify-items-center medium:start-[calc(var(--spacing-navigation-rail)+1.5rem)] medium:bottom-[max(--spacing(6),calc(var(--pinned-bar,0px)+--spacing(2)))] medium:justify-items-start expanded:start-[calc(var(--spacing-web-sidebar)+1.5rem)] [&>*]:col-start-1 [&>*]:row-start-1"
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
            onLeave={() => focusBack(from.current)}
            onDone={() => queue.dismiss(current.id)}
          />
        ) : null}
      </div>
    </SnackbarContext>
  );
}

/**
 * The focus leaves a pressed action, which goes: back where it was, else to
 * the page's content, so the next Tab doesn't start from the top.
 */
function focusBack(to: Element | null) {
  const back =
    to instanceof HTMLElement && to !== document.body && to.isConnected
      ? to
      : document.getElementById("contenu");
  back?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
}

/**
 * A bar pinned to the window's foot (setup's steps 5 and 6): the snackbars
 * show above it, so they never cover what it says, wherever the end of the
 * page leaves it.
 */
export function usePinnedBar(ref: RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!on || !bar) return;
    const { style } = document.documentElement;
    const place = () =>
      style.setProperty(
        "--pinned-bar",
        `${Math.max(0, window.innerHeight - bar.getBoundingClientRect().top)}px`,
      );
    place();
    const observer = new ResizeObserver(place);
    observer.observe(bar);
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      style.removeProperty("--pinned-bar");
    };
  }, [ref, on]);
}

/** The action's 40px pill; its target grows to 48px on touch (10-accessibility § Touch and pointer). */
export const snackbarActionClasses =
  "state-layer touch-target h-button shrink-0 rounded-full px-3 text-label-large text-inverse-primary focus-visible:outline-inverse-primary";

function Snackbar({
  item,
  leaving = false,
  onLeave,
  onDone,
}: {
  item: SnackbarItem;
  leaving?: boolean;
  /** Its action is pressed: the button goes, and the focus before it. */
  onLeave?: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  // The current snackbar keeps its instance (same key) when it becomes the
  // leaving one, so its fade can run: the clock then restarts at the exit
  // duration.
  const [clock] = useState(
    () => new SnackbarClock(item, leaving, clockValue("--duration-exit")),
  );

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
      className="pocket-snackbar pointer-events-auto flex flex-wrap justify-end min-h-snackbar-one-line w-full max-w-snackbar-max-width items-center gap-2 rounded-small bg-inverse-surface ps-4 pe-2 py-1 text-body-medium text-inverse-on-surface shadow-level3 medium:w-auto data-leaving:pointer-events-none"
    >
      {/* At 200 % (188 px) the action goes under the message when the two
          don't fit side by side (WCAG 1.4.10), at the end of the line. */}
      {/* Two lines and 60 characters are a copy limit (09-content), not a
          clamp: text spacing overrides must not cut it (WCAG 1.4.12). */}
      <p className="flex-1 py-2">{item.message}</p>
      {item.action ? (
        <button
          type="button"
          className={snackbarActionClasses}
          onClick={() => {
            onLeave?.();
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
