import {
  ApiError,
  ERROR_MESSAGES,
  RotationOvertakenError,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { RotationRefusedError, rotateUnlessRefused } from "./rotation-refused";

describe("a rotation whose new envelope the relay refuses", () => {
  it("409 conflict (another device holds the Pocket's new key): the saved rotation is put away, never resumed, and the phone pairs", async () => {
    const drop = vi.fn(async () => {});
    const rotate = vi.fn(async () => {
      throw new ApiError(409, "conflict", "changed");
    });
    await expect(rotateUnlessRefused(rotate, drop)).rejects.toBeInstanceOf(
      RotationRefusedError,
    );
    expect(rotate).toHaveBeenCalledOnce();
    expect(drop).toHaveBeenCalledOnce();
  });

  it("another key passed it on the way: the phone pairs", async () => {
    const away = vi.fn(async () => {});
    await expect(
      rotateUnlessRefused(async () => {
        throw new RotationOvertakenError();
      }, away),
    ).rejects.toBeInstanceOf(RotationRefusedError);
  });

  it("anything else stays saved for the resume", async () => {
    const drop = vi.fn(async () => {});
    const offline = new ApiError(0, "network", "down");
    await expect(
      rotateUnlessRefused(async () => {
        throw offline;
      }, drop),
    ).rejects.toBe(offline);
    // A 409 that isn't Pocket's answer, as the client reads it.
    const page = new ApiError(409, "conflict", ERROR_MESSAGES.network);
    await expect(
      rotateUnlessRefused(async () => {
        throw page;
      }, drop),
    ).rejects.toBe(page);
    expect(drop).not.toHaveBeenCalled();
    expect(await rotateUnlessRefused(async () => 7, drop)).toBe(7);
  });
});
