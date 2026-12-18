// Promises the UI starts and doesn't await (a retry, an undo, a sheet's
// hide): their rejection is always handled, never left to surface as an
// unhandled rejection. The error goes to `console.error` (LogBox in
// development, the device log in a release build), then the handlers run.
// A refusal the screen already explains (a 4xx, the close's and reopen's
// "ops still unsent", or their _Disponible en ligne_) only goes to the log:
// no LogBox over its snackbar.
import { ApiError } from "@pocket/shared";
import { QUEUED_AT_CLOSE } from "@/data/close";

export type Report = (error: unknown) => void;

/** A refusal the UI words itself, not a fault. */
export function isExpectedRefusal(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;
  return (
    error.code === QUEUED_AT_CLOSE ||
    // The close's and reopen's _Disponible en ligne_ (not caught up).
    error.code === "offline" ||
    (error.status >= 400 && error.status < 500)
  );
}

const toConsole: Report = (error) =>
  isExpectedRefusal(error) ? console.log(error) : console.error(error);

export function settle<T>(
  promise: Promise<T>,
  handlers: {
    done?: (value: T) => void;
    failed?: (error: unknown) => void;
    /** After either: stop a spinner, close a sheet. */
    always?: () => void;
  } = {},
  report: Report = toConsole,
): void {
  promise.then(
    (value) => {
      handlers.done?.(value);
      handlers.always?.();
    },
    (error: unknown) => {
      report(error);
      handlers.failed?.(error);
      handlers.always?.();
    },
  );
}

/** A sheet's own close: hide it (its slide out), then `onClose`, even if hiding fails. */
export function closeAfter(
  hide: (() => Promise<void>) | undefined,
  onClose: () => void,
  report: Report = toConsole,
): void {
  settle(hide ? hide() : Promise.resolve(), { always: onClose }, report);
}
