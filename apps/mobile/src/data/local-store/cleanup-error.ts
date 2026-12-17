/** The primary budget is gone. Keep its owner until the remaining cleanup can be retried. */
export class CleanupAfterWipeError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "Local cleanup failed", {
      cause,
    });
  }
}
