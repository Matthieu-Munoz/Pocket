// Promises the UI starts and doesn't await (a retry, an undo, a sheet's
// hide): their rejection is always handled, never left to surface as an
// unhandled rejection. The error goes to `console.error` (LogBox in
// development, the device log in a release build), then the handlers run.

export type Report = (error: unknown) => void;

const toConsole: Report = (error) => console.error(error);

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
