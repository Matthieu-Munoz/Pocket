import { ApiError, type Id } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { nameOpenStore } from "@/local/identity";
import { LeaderLostError, NoLeaderError, NotPulledError } from "@/local/tabs";
import {
  apiErrorMessage,
  holdSignInRedirect,
  notesUse,
  signInOnExpiry,
  trackedFetch,
} from "./api";

describe("apiErrorMessage", () => {
  it("returns the French message of an API error", () => {
    expect(
      apiErrorMessage(
        new ApiError(409, "conflict", "Ce groupe a encore des lignes"),
      ),
    ).toBe("Ce groupe a encore des lignes");
  });

  it("says a write the browser's store didn't take was this browser's, never the server's (it never went there)", () => {
    for (const error of [
      new NoLeaderError(),
      new LeaderLostError(),
      new NotPulledError(),
    ]) {
      expect(apiErrorMessage(error), error.name).toBe(
        "Ce navigateur n’a pas pu l’enregistrer. Réessaie.",
      );
    }
  });

  it("says the server doesn't answer for anything else", () => {
    expect(apiErrorMessage(new TypeError("boom"))).toBe(
      "Pocket ne répond pas. Réessaie dans un moment.",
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

describe("notesUse (a sign-out nobody saw end no longer empties a budget in use)", () => {
  const is = { pocketId: "one" as Id, deviceId: "browser" as Id };
  const call = async (
    url: string,
    status: number,
    open = true,
    askedBefore = true,
  ) => {
    const used = vi.fn();
    let asked = askedBefore;
    const unname = open ? nameOpenStore(is, () => {}) : () => {};
    const answer = {
      ok: status < 400,
      status,
      headers: { get: () => null },
      text: async () => "",
    };
    const send = async () => {
      asked = true;
      return answer;
    };
    await notesUse(
      send,
      used,
      () => asked,
    )(url, { method: "GET", headers: {} });
    unname();
    return used.mock.calls;
  };

  it("says so on a call its session answered, never on another one", async () => {
    expect(await call("/api/sync/changes", 200)).toEqual([["one"]]);
    expect(await call("/api/sync/changes", 401)).toEqual([]);
    expect(await call("/api/sync/changes", 503)).toEqual([]);
    expect(await call("/api/auth/logout", 200)).toEqual([]);
    expect(await call("/api/me", 200, false)).toEqual([]);
  });

  it("a call sent before the sign-out was asked for says nothing of what came after", async () => {
    expect(await call("/api/sync/changes", 200, true, false)).toEqual([]);
  });
});

describe("signInOnExpiry (a 401 sends to /connexion)", () => {
  const response = (status: number) => ({
    status,
    ok: status < 400,
    headers: { get: () => null },
    text: async () => "",
  });
  const here = { pathname: "/activity", search: "?month=2026-11" };

  it("a 401 from the API sends to sign-in, marked expired, back to this page after", async () => {
    const go = vi.fn();
    const f = signInOnExpiry(async () => response(401), {
      go,
      here: () => here,
    });
    const res = await f("/api/sync/changes", { method: "GET", headers: {} });
    expect(res.status).toBe(401);
    expect(go).toHaveBeenCalledWith(
      "/connexion?next=%2Factivity%3Fmonth%3D2026-11&expired=1",
    );
  });

  it("leaves the sign-in routes' own 401s to their screens, and any other status alone", async () => {
    const go = vi.fn();
    const unauthorized = signInOnExpiry(async () => response(401), {
      go,
      here: () => here,
    });
    await unauthorized("/api/auth/google", { method: "POST", headers: {} });
    await unauthorized("/api/auth/session", { method: "GET", headers: {} });
    const conflict = signInOnExpiry(async () => response(409), {
      go,
      here: () => here,
    });
    await conflict("/api/lines", { method: "GET", headers: {} });
    expect(go).not.toHaveBeenCalled();
  });

  it("a removed browser (401 device_revoked) goes to the revoked page, not the sign-in; the body still reaches the caller", async () => {
    const go = vi.fn();
    const body = JSON.stringify({
      error: {
        code: "device_revoked",
        message: "Cet appareil a été retiré de ton Pocket.",
      },
    });
    const f = signInOnExpiry(
      async () => ({ ...response(401), text: async () => body }),
      { go, here: () => here },
    );
    const res = await f("/api/me", { method: "GET", headers: {} });
    expect(go).toHaveBeenCalledWith("/unlock?etat=retire");
    expect(res.status).toBe(401);
    expect(await res.text()).toBe(body);
    // Already there: no loop.
    const there = signInOnExpiry(
      async () => ({ ...response(401), text: async () => body }),
      { go, here: () => ({ pathname: "/unlock", search: "?etat=retire" }) },
    );
    await there("/api/me", { method: "GET", headers: {} });
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("leaves a 401 alone while a sign-out or a deletion holds the redirect", async () => {
    // Signing out or deleting the account ends the session on purpose: a
    // sync started meanwhile (the tab shown again, back online, a backoff
    // retry) gets a 401 that mustn't take the page away mid-flow.
    const go = vi.fn();
    const f = signInOnExpiry(async () => response(401), {
      go,
      here: () => here,
    });
    const release = holdSignInRedirect();
    const again = holdSignInRedirect();
    await f("/api/sync/changes", { method: "GET", headers: {} });
    release();
    release(); // twice: still held by `again`
    await f("/api/sync/changes", { method: "GET", headers: {} });
    expect(go).not.toHaveBeenCalled();
    again();
    await f("/api/sync/changes", { method: "GET", headers: {} });
    expect(go).toHaveBeenCalledTimes(1);
  });
});
