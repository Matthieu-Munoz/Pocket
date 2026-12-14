// Runs once when a server starts, before it takes requests: a production
// server with POCKET_TODAY set (or a malformed one anywhere) refuses to start
// instead of answering every request with the wrong figures.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { todayOverride } = await import("./server/today");
    todayOverride();
    // Local-first: a production server with a development door open
    // (POCKET_DEV_SIGN_IN, POCKET_DEV_KEY) refuses to start; one without the
    // privacy page's contact starts with a warning.
    const { assertSafeEnv, warnUnsetEnv } = await import("./server/env");
    assertSafeEnv();
    warnUnsetEnv();
  }
}
