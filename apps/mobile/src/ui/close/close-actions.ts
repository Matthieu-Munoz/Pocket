// What the close and the reopen do once asked (month-close.md § Step 3, _On
// Clôturer novembre_; § States: Reopen, Offline, Error on close). Plain
// functions over the screen's setters, so tests can drive each path.
//
// - A close that may not have reached the server (no answer, a 5xx, not an
//   `ApiError`) offers _Réessayer_: closing is idempotent (a second `POST`
//   answers the stored close). A refusal (a 4xx, or ops still queued) says
//   its sentence, with no retry. Nothing here touches the choice: the screen
//   keeps it.
// - Closed, the page stays (D14): the last slip goes in, the stroke closes
//   the pocket, and the snackbar's _Annuler_ reopens the month.
import {
  ApiError,
  CLOSE_COPY as C,
  CLOTURE_COPY,
  type CloseResponse,
  ERROR_MESSAGES,
  formatMoney,
  type MonthKey,
  monthName,
  parseMonthKey,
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
  /** CONFIRM, the last slip in and the stroke (close.close). */
  closed: () => void;
  /** Refused or no answer: the slip stays, with its choice. */
  failed: (failure: unknown) => void;
  retry: () => void;
  /** _Annuler_ on the snackbar: the month is reopened. */
  undo: () => void;
  /** After either: the button's spinner stops. */
  settled: () => void;
  report?: Report;
};

/** `month.close` and what the page does with its answer: it stays, closed. */
export function runCloseRequest(month: MonthKey, run: CloseRun): void {
  settle(
    run.send(),
    {
      done: (answer) => {
        run.closed();
        const amount = answer.pendingTransfer?.amount ?? null;
        run.show({
          message: CLOTURE_COPY.closedSnack(
            monthName(parseMonthKey(month)[1], "long"),
            amount === null ? null : formatMoney(amount),
          ),
          action: { label: CLOTURE_COPY.cancel, onPress: run.undo },
        });
      },
      failed: (e) => {
        run.failed(e);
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
  /** _Réessayer_ on the unsent ops' refusal. */
  retryUnsent: () => void;
  /** To the later month in the way. */
  seeMonth: (month: MonthKey) => void;
  report?: Report;
}) {
  return {
    /** _Rouvrir_ asks first; _Rouvre d’abord décembre._ says why not, and leads there. */
    menuItem: () => {
      i.setMenu(false);
      const { label, blockedBy } = i.reopen;
      if (blockedBy)
        i.show({
          message: label,
          action: {
            label: CLOTURE_COPY.seeBlocking,
            onPress: () => i.seeMonth(blockedBy),
          },
        });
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
