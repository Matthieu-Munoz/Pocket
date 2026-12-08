import { ApiError } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { apiErrorMessage, trackedFetch } from "./api";

describe("apiErrorMessage", () => {
  it("returns the French message of an API error", () => {
    expect(
      apiErrorMessage(
        new ApiError(409, "conflict", "Ce groupe a encore des lignes"),
      ),
    ).toBe("Ce groupe a encore des lignes");
  });

  it("says the server doesn't answer for anything else", () => {
    expect(apiErrorMessage(new TypeError("boom"))).toBe(
      "Le serveur ne répond pas. Réessaie dans un moment.",
    );
  });
});

describe("trackedFetch (the API client reports to the online store)", () => {
  const response = (status: number) => ({
    status,
    ok: status < 400,
    headers: { get: () => null },
    text: async () => "",
  });

  it("reports an answer, an error status included", async () => {
    const done = vi.fn();
    const f = trackedFetch(
      async () => response(409),
      () => done,
    );
    await f("/api/lines", { method: "GET", headers: {} });
    expect(done).toHaveBeenCalledWith("answered");
  });

  it("reports a network failure or a gateway error as unanswered", async () => {
    const done = vi.fn();
    const failing = trackedFetch(
      async () => {
        throw new TypeError("Failed to fetch");
      },
      () => done,
    );
    await expect(
      failing("/api/lines", { method: "GET", headers: {} }),
    ).rejects.toThrow();
    const gateway = trackedFetch(
      async () => response(502),
      () => done,
    );
    await gateway("/api/lines", { method: "GET", headers: {} });
    expect(done.mock.calls).toEqual([["unanswered"], ["unanswered"]]);
  });
});
