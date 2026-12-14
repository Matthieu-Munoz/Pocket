// Signing out and deleting the account on the web (design §8.5; plan, wave
// LB follow-ups): signing out wipes this browser's copy once the server has
// ended the session (or it had already ended); a refused sign-out keeps it.
import { ApiError } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { signOutAndWipe } from "./leave";

describe("signOutAndWipe", () => {
  it("ends the session, then wipes this browser's copy", async () => {
    const order: string[] = [];
    await signOutAndWipe({
      logout: async () => {
        order.push("logout");
      },
      wipe: async () => {
        order.push("wipe");
      },
    });
    expect(order).toEqual(["logout", "wipe"]);
  });

  it("a session already ended elsewhere (401) still wipes", async () => {
    const wipe = vi.fn(async () => {});
    await signOutAndWipe({
      logout: async () => {
        throw new ApiError(401, "unauthorized", "x");
      },
      wipe,
    });
    expect(wipe).toHaveBeenCalledTimes(1);
  });

  it("a refused or unanswered sign-out keeps the copy and says why", async () => {
    const wipe = vi.fn(async () => {});
    const error = new ApiError(0, "network", "Le serveur ne répond pas.");
    await expect(
      signOutAndWipe({
        logout: async () => {
          throw error;
        },
        wipe,
      }),
    ).rejects.toBe(error);
    expect(wipe).not.toHaveBeenCalled();
  });

  it("a wipe that fails doesn't keep the browser signed in", async () => {
    await expect(
      signOutAndWipe({
        logout: async () => {},
        wipe: async () => {
          throw new Error("blocked");
        },
      }),
    ).resolves.toBeUndefined();
  });
});
