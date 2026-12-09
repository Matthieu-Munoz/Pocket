// Runs once when a server starts, before it takes requests: a production
// server with POCKET_TODAY set (or a malformed one anywhere) refuses to start
// instead of answering every request with the wrong figures.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { todayOverride } = await import("./server/today");
    todayOverride();
  }
}
