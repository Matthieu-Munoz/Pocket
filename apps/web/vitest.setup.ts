// Unit and integration tests call route handlers directly, outside a Next
// request: `connection()` (which keeps a handler at request time, see
// serviceRoute) would throw there, so it resolves at once.
import { vi } from "vitest";

// The legacy routes are closed unless opened (server/legacy/read-only.ts).
// Their services' tests call them without a session; the tests of the closed
// state set the variable themselves.
process.env.POCKET_LEGACY_READ_ONLY = "0";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(async () => {}),
}));
