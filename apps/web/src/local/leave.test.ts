// Signing out and deleting the account on the web (design §8.5; plan, wave
// LB follow-ups): signing out wipes this browser's copy once the server has
// ended the session (or it had already ended); a refused sign-out keeps it.
// Unsent changes are never wiped without the typed confirmation, and the
// 401 these flows bring on themselves doesn't take the page away.
import { ApiError } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  askAccountDeletion,
  signOutAndWipe,
  UnsentChangesError,
  unsentAfterPush,
} from "./leave";

const noUnsent = async () => 0;

describe("signOutAndWipe", () => {
  it("ends the session, then wipes this browser's copy", async () => {
    const order: string[] = [];
    await signOutAndWipe({
      unsent: async () => {
        order.push("count");
        return 0;
      },
      logout: async () => {
        order.push("logout");
      },
      wipe: async () => {
        order.push("wipe");
      },
    });
    expect(order).toEqual(["count", "logout", "wipe"]);
  });

  it("a session already ended elsewhere (401) still wipes", async () => {
    const wipe = vi.fn(async () => {});
    await signOutAndWipe({
      unsent: noUnsent,
      logout: async () => {
        throw new ApiError(401, "unauthorized", "x");
      },
      wipe,
    });
    expect(wipe).toHaveBeenCalledTimes(1);
  });

  it("a refused or unanswered sign-out keeps the copy and says why", async () => {
    const wipe = vi.fn(async () => {});
    const error = new ApiError(0, "network", "Pocket ne répond pas.");
    await expect(
      signOutAndWipe({
        unsent: noUnsent,
        logout: async () => {
          throw error;
        },
        wipe,
      }),
    ).rejects.toBe(error);
    expect(wipe).not.toHaveBeenCalled();
  });

  it("is noted before it is asked; a failure asks whether the session ended all the same", async () => {
    const run = async (ended: boolean | null) => {
      const order: string[] = [];
      const step = (name: string) => async () => void order.push(name);
      const end = await signOutAndWipe({
        unsent: noUnsent,
        asked: {
          mark: step("mark"),
          ended: async () => {
            order.push("ended");
            return ended;
          },
        },
        logout: async () => {
          order.push("logout");
          throw new ApiError(0, "network", "x");
        },
        wipe: step("wipe"),
      }).then(
        () => "out",
        () => "in",
      );
      return [...order, end];
    };
    const asked = ["mark", "logout", "ended"];
    expect(await run(true)).toEqual([...asked, "wipe", "out"]);
    expect(await run(false)).toEqual([...asked, "in"]);
    expect(await run(null)).toEqual([...asked, "in"]);
  });

  it("a wipe that fails doesn't keep the browser signed in, and is told", async () => {
    const wipeFailed = vi.fn();
    await expect(
      signOutAndWipe({
        unsent: noUnsent,
        logout: async () => {},
        wipe: async () => {
          throw new Error("blocked");
        },
        wipeFailed,
      }),
    ).resolves.toBeUndefined();
    expect(wipeFailed.mock.calls).toEqual([[]]);
  });

  it("unsent changes stop it before the session ends, nothing wiped, unless the loss is confirmed", async () => {
    const logout = vi.fn(async () => {});
    const wipe = vi.fn(async () => {});
    const unsent = async () => 2;
    const refused = signOutAndWipe({ unsent, logout, wipe });
    await expect(refused).rejects.toBeInstanceOf(UnsentChangesError);
    await expect(refused).rejects.toMatchObject({ unsent: 2 });
    expect(logout).not.toHaveBeenCalled();
    expect(wipe).not.toHaveBeenCalled();

    // A 401 (the session ended elsewhere) doesn't skip the question either.
    const gone = vi.fn(async () => {
      throw new ApiError(401, "unauthorized", "x");
    });
    await expect(
      signOutAndWipe({ unsent, logout: gone, wipe }),
    ).rejects.toBeInstanceOf(UnsentChangesError);
    expect(wipe).not.toHaveBeenCalled();

    // SUPPRIMER typed: the changes go with the copy.
    await signOutAndWipe({ unsent, logout, wipe, lossConfirmed: true });
    expect(wipe).toHaveBeenCalledTimes(1);
  });

  it("a count that fails keeps the copy", async () => {
    const wipe = vi.fn(async () => {});
    const logout = vi.fn(async () => {});
    await expect(
      signOutAndWipe({
        unsent: async () => {
          throw new Error("IndexedDB");
        },
        logout,
        wipe,
      }),
    ).rejects.toThrow("IndexedDB");
    expect(logout).not.toHaveBeenCalled();
    expect(wipe).not.toHaveBeenCalled();
  });

  it("holds the sign-in redirect from before the session ends; lets it go only when it stays signed in", async () => {
    const order: string[] = [];
    const hold = () => {
      order.push("hold");
      return () => order.push("release");
    };
    await signOutAndWipe({
      unsent: noUnsent,
      logout: async () => {
        order.push("logout");
      },
      wipe: async () => {
        order.push("wipe");
      },
      holdRedirect: hold,
    });
    expect(order).toEqual(["hold", "logout", "wipe"]);

    order.length = 0;
    await expect(
      signOutAndWipe({
        unsent: noUnsent,
        logout: async () => {
          throw new ApiError(0, "network", "x");
        },
        wipe: async () => {},
        holdRedirect: hold,
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(order).toEqual(["hold", "release"]);

    order.length = 0;
    await expect(
      signOutAndWipe({
        unsent: async () => 1,
        logout: async () => {},
        wipe: async () => {},
        holdRedirect: hold,
      }),
    ).rejects.toBeInstanceOf(UnsentChangesError);
    expect(order).toEqual(["hold", "release"]);
  });
});

describe("askAccountDeletion", () => {
  it("holds the sign-in redirect before asking, and keeps it held once asked (the next question is the person's)", async () => {
    const order: string[] = [];
    await askAccountDeletion({
      remove: async () => {
        order.push("delete");
      },
      holdRedirect: () => {
        order.push("hold");
        return () => order.push("release");
      },
    });
    expect(order).toEqual(["hold", "delete"]);
  });

  it("a refused deletion lets the redirect go and says why", async () => {
    const order: string[] = [];
    const error = new ApiError(0, "network", "x");
    await expect(
      askAccountDeletion({
        remove: async () => {
          throw error;
        },
        holdRedirect: () => {
          order.push("hold");
          return () => order.push("release");
        },
      }),
    ).rejects.toBe(error);
    expect(order).toEqual(["hold", "release"]);
  });
});

describe("unsentAfterPush (design §8.5: pushed first, or listed)", () => {
  it("sends first when something is unsent, then counts what is left", async () => {
    const order: string[] = [];
    let left = 3;
    const n = await unsentAfterPush({
      count: async () => {
        order.push(`count ${left}`);
        return left;
      },
      push: async () => {
        order.push("push");
        left = 1;
      },
    });
    expect(n).toBe(1);
    expect(order).toEqual(["count 3", "push", "count 1"]);
  });

  it("nothing unsent, or no push (offline): only counts", async () => {
    const push = vi.fn(async () => {});
    expect(await unsentAfterPush({ count: noUnsent, push })).toBe(0);
    expect(push).not.toHaveBeenCalled();
    expect(await unsentAfterPush({ count: async () => 2 })).toBe(2);
  });

  it("a push that fails or hangs still ends in a count: the dialog lists them", async () => {
    const failing = await unsentAfterPush({
      count: async () => 2,
      push: async () => {
        throw new Error("network");
      },
    });
    expect(failing).toBe(2);
    const hanging = await unsentAfterPush({
      count: async () => 2,
      push: () => new Promise(() => {}),
      timeoutMs: 5,
    });
    expect(hanging).toBe(2);
  });
});
