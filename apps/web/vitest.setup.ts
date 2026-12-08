// Unit and integration tests call route handlers directly, outside a Next
// request: `connection()` (which keeps a handler at request time, see
// serviceRoute) would throw there, so it resolves at once.
import { vi } from "vitest";

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(async () => {}),
}));
