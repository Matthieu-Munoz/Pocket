// Fire-and-forget promises in the UI never leave a rejection unhandled
// (U6): the handlers run either way and the error is reported.

import { ApiError } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { closeAfter, isExpectedRefusal, settle } from "./settle";

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("settle", () => {
  it("passes the value, then always", async () => {
    const done = vi.fn();
    const always = vi.fn();
    settle(Promise.resolve(3), { done, always });
    await flush();
    expect(done).toHaveBeenCalledWith(3);
    expect(always).toHaveBeenCalledOnce();
  });

  it("a rejection is reported and handled: failed, then always", async () => {
    const report = vi.fn();
    const failed = vi.fn();
    const always = vi.fn();
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const error = new Error("storage");
    settle(Promise.reject(error), { failed, always }, report);
    await flush();
    process.off("unhandledRejection", unhandled);
    expect(report).toHaveBeenCalledWith(error);
    expect(failed).toHaveBeenCalledWith(error);
    expect(always).toHaveBeenCalledOnce();
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("closeAfter (sheets: hide, then close)", () => {
  it("closes once the sheet is hidden", async () => {
    const onClose = vi.fn();
    closeAfter(() => Promise.resolve(), onClose);
    await flush();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes even if hiding rejects", async () => {
    const onClose = vi.fn();
    closeAfter(
      () => Promise.reject(new Error("gone")),
      onClose,
      () => {},
    );
    await flush();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes at once without a sheet to hide", async () => {
    const onClose = vi.fn();
    closeAfter(undefined, onClose);
    await flush();
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("isExpectedRefusal", () => {
  it("a refusal the screen explains is not a fault", () => {
    expect(isExpectedRefusal(new ApiError(0, "queued", "x"))).toBe(true);
    expect(isExpectedRefusal(new ApiError(409, "conflict", "x"))).toBe(true);
  });
  it("the close's _Disponible en ligne_ refusal is a snackbar, not a LogBox", () => {
    expect(
      isExpectedRefusal(new ApiError(503, "offline", "Disponible en ligne")),
    ).toBe(true);
  });
  it("a server error, no answer or another error is", () => {
    expect(isExpectedRefusal(new ApiError(500, "server", "x"))).toBe(false);
    expect(isExpectedRefusal(new ApiError(0, "network", "x"))).toBe(false);
    expect(isExpectedRefusal(new Error("storage"))).toBe(false);
  });
});
