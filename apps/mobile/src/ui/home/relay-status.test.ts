import { describe, expect, it, vi } from "vitest";
import { relayFailed } from "./relay-status";

vi.mock("@/data/local-store", () => ({}));

const status = {
  state: "idle" as const,
  outbox: 3,
  quarantine: 0,
  lastSyncedAt: null,
  error: null,
};

describe("relayFailed", () => {
  it("counts the outbox only when the relay refused it", () => {
    expect(relayFailed({ ...status, state: "failed" })).toBe(3);
    expect(relayFailed(status)).toBe(0);
    expect(relayFailed({ ...status, state: "offline" })).toBe(0);
  });
});
