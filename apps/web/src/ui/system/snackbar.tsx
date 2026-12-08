"use client";

import {
  createContext,
  type ReactNode,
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
  type SnackbarItem,
  SnackbarQueue,
  snackbarDuration,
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
  const current = useSyncExternalStore(
    useCallback((listener: () => void) => queue.subscribe(listener), [queue]),
    () => queue.current,
    () => null,
  );
  const api = useMemo<SnackbarApi>(
    () => ({ show: (message, action) => queue.push({ message, action }) }),
    [queue],
  );
  return (
    <SnackbarContext value={api}>
      {children}
      {/* After the main content in DOM order, so Tab reaches the action from the end of the page. */}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--spacing-navigation-bar)+0.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center min-[600px]:start-[calc(var(--spacing-navigation-rail)+1.5rem)] min-[600px]:bottom-6 min-[600px]:justify-start min-[840px]:start-[calc(var(--spacing-web-sidebar)+1.5rem)]"
      >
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

function Snackbar({
  item,
  onDone,
}: {
  item: SnackbarItem;
  onDone: () => void;
}) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(snackbarDuration(item));
  const startedAt = useRef(0);

  useEffect(() => {
    if (paused) return;
    startedAt.current = Date.now();
    const timer = setTimeout(onDone, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, onDone]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pausing the timer on hover is not an interaction (WCAG 2.2.1)
    <div
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex min-h-snackbar-one-line w-full max-w-snackbar-max-width items-center gap-2 rounded-small bg-inverse-surface ps-4 pe-2 py-1 text-body-medium text-inverse-on-surface shadow-level3 min-[600px]:w-auto"
    >
      <p className="line-clamp-2 flex-1 py-2">{item.message}</p>
      {item.action ? (
        <button
          type="button"
          className="state-layer morph h-button shrink-0 rounded-full px-3 text-label-large text-inverse-primary focus-visible:outline-inverse-primary"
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
