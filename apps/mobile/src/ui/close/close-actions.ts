// What the close and the reopen do once asked (month-close.md § Step 3, _On
// Clôturer novembre_; § States: Reopen, Offline, Error on close). Plain
// functions over the screen's setters, so tests can drive each path.
//
// - A close that may not have reached the server (no answer, a 5xx, not an
//   `ApiError`) offers _Réessayer_: closing is idempotent (a second `POST`
//   answers the stored close). A refusal (a 4xx, or ops still queued) says
//   its sentence, with no retry. Nothing here touches the choice: the screen
//   keeps it.
// - The flow stays pinned on screen while its own close lands (the store
//   writes the close into the cache before the answer returns); a failure
//   releases it.
import {
  ApiError,
  CLOSE_COPY as C,
  type CloseResponse,
  closeSnackbar,
  ERROR_MESSAGES,
  type MonthKey,
} from "@pocket/shared";
import { QUEUED_AT_CLOSE } from "@/data/close";
import { type Report, settle } from "../settle";
import type { SnackbarRequest } from "../system/snackbar/model";
import { CLOSE_ANDROID_COPY as A } from "./copy";

/**
 * Whether the close can reach the relay (local-first, Task RMT1): always
 * with sync off (`local`); with Cloud Sync on, not offline, signed in, and
 * not turned off elsewhere. The button is disabled otherwise, with
 * _Disponible en ligne_.
 */
export function canSync(status: { state: string }): boolean {
  return (
    status.state === "local" ||
    (status.state !== "offline" &&
      status.state !== "expired" &&
      status.state !== "syncOff")
  );
}

/**
 * The close (or reopen) once the phone is caught up, Cloud Sync on: it
 * sends and pulls first (`caughtUp`); not caught up, it is refused with
 * _Disponible en ligne_ and nothing is written (no _Réessayer_: the button
 * is there again).
 */
export async function whenCaughtUp<T>(
  caughtUp: () => Promise<boolean>,
  write: () => Promise<T>,
): Promise<T> {
  if (!(await caughtUp())) throw new ApiError(503, "offline", A.online);
  return write();
}

/** After a close, the header's `task_alt` shows this long before leaving. */
export const CLOSED_PAUSE_MS = 600;

/** No answer, a server error, or not the API's error at all: worth a retry. */
function mayRetry(e: unknown): boolean {
  return (
    !(e instanceof ApiError) || e.code === "network" || e.code === "server"
  );
}

function failureMessage(e: unknown): string {
  return e instanceof ApiError && !mayRetry(e)
    ? e.message
    : ERROR_MESSAGES.network;
}

export type CloseRun = {
  send: () => Promise<CloseResponse>;
  show: (request: SnackbarRequest) => void;
  /** CONFIRM and the header's `task_alt`. */
  closed: () => void;
  leave: () => void;
  later: (run: () => void, ms: number) => void;
  /** The flow kept on screen (true) while the close runs, released (false) when it fails. */
  pin: (on: boolean) => void;
  retry: () => void;
  /** After either: the button's spinner stops. */
  settled: () => void;
  report?: Report;
};

/** `POST close` and what the screen does with its answer. */
export function runCloseRequest(month: MonthKey, run: CloseRun): void {
  run.pin(true);
  settle(
    run.send(),
    {
      done: (answer) => {
        run.closed();
        run.show({
          message: closeSnackbar(month, answer.pendingTransfer?.amount ?? null),
        });
        run.later(run.leave, CLOSED_PAUSE_MS);
      },
      failed: (e) => {
        run.pin(false);
        run.show({
          message: failureMessage(e),
          action: mayRetry(e)
            ? { label: C.retry, onPress: run.retry }
            : undefined,
        });
      },
      always: run.settled,
    },
    run.report,
  );
}

/**
 * Leaving the flow at most once: after a close it leaves when the pause runs
 * out, or at once on back, and the pause's timer is cleared then and when
 * the screen goes (`dispose`).
 */
export function leavingOnce<T>(
  leave: () => void,
  timers: {
    set: (run: () => void, ms: number) => T;
    clear: (timer: T) => void;
  },
) {
  let left = false;
  let timer: { id: T } | null = null;
  const dispose = () => {
    if (timer) timers.clear(timer.id);
    timer = null;
  };
  return {
    leave: () => {
      if (left) return;
      left = true;
      dispose();
      leave();
    },
    later: (run: () => void, ms: number) => {
      if (left) return;
      dispose();
      timer = {
        id: timers.set(() => {
          timer = null;
          run();
        }, ms),
      };
    },
    dispose,
  };
}

/** The closed summary's overflow item and its dialog's buttons. */
export function closedSummaryActions(i: {
  month: MonthKey;
  reopen: { label: string; blockedBy: MonthKey | null };
  online: boolean;
  show: (request: SnackbarRequest) => void;
  setMenu: (open: boolean) => void;
  setAsking: (open: boolean) => void;
  send: (month: MonthKey) => Promise<unknown>;
  /** A reopen on its way: a second tap does nothing. */
  busy: { current: boolean };
  /** _Réessayer_ on the unsent ops' refusal: the sync sheet's retry (`retryPending`). */
  retryUnsent: () => void;
  report?: Report;
}) {
  return {
    /** _Rouvrir_ asks first; _Rouvre d’abord décembre._ only says why not. */
    menuItem: () => {
      i.setMenu(false);
      if (i.reopen.blockedBy) i.show({ message: i.reopen.label });
      else i.setAsking(true);
    },
    /** The dialog's _Rouvrir_. */
    confirm: () => {
      i.setAsking(false);
      if (!i.online) {
        i.show({ message: A.online });
        return;
      }
      if (i.busy.current) return;
      i.busy.current = true;
      settle(
        i.send(i.month),
        {
          // Ops still unsent: the reopen's own sentence, and _Réessayer_
          // sends them (the reopen itself is tapped again after).
          failed: (e) =>
            i.show(
              e instanceof ApiError && e.code === QUEUED_AT_CLOSE
                ? {
                    message: e.message,
                    action: { label: C.retry, onPress: i.retryUnsent },
                  }
                : { message: failureMessage(e) },
            ),
          always: () => {
            i.busy.current = false;
          },
        },
        i.report,
      );
    },
    /** The dialog's _Annuler_, or dismissed. */
    cancel: () => i.setAsking(false),
  };
}
