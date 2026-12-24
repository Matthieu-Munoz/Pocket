import { describe, expect, it, vi } from "vitest";
import { rememberPlace, settleAddress, takePlace } from "./return-place";
import { placeAfterSignIn } from "./sign-in-place";

function tab() {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  return () => storage;
}

describe("placeAfterSignIn", () => {
  it("comes back to the record that was open, and keeps its search for the page", () => {
    const store = tab();
    const place = { href: "/activity?month=2026-11#tx=a", q: "resto" };
    rememberPlace(() => place, store);
    expect(placeAfterSignIn("/activity?month=2026-11", "", store)).toBe(
      place.href,
    );
    expect(takePlace(store)).toEqual(place);
    expect(takePlace(store)).toBeNull();
  });

  it("goes to next alone when another page was kept", () => {
    const store = tab();
    rememberPlace(() => ({ href: "/plan#line=a", q: "" }), store);
    expect(placeAfterSignIn("/settings", "", store)).toBe("/settings");
  });

  it("takes the fragment the browser carried over a redirect", () => {
    expect(placeAfterSignIn("/plan", "#line=a", tab())).toBe("/plan#line=a");
    expect(placeAfterSignIn("/plan", "#contenu", tab())).toBe("/plan");
  });

  it("gives a next from before its present form", () => {
    const store = tab();
    expect(placeAfterSignIn("/activity?q=resto", "", store)).toBe("/activity");
    expect(takePlace(store)).toEqual({ href: "/activity", q: "resto" });
    expect(placeAfterSignIn("/accounts/pots/a", "", tab())).toBe(
      "/accounts#pot=a",
    );
  });

  it("opens next when the tab's storage is refused", () => {
    const refused = () => {
      throw new Error("denied");
    };
    expect(() =>
      rememberPlace(() => ({ href: "/plan", q: "" }), refused),
    ).not.toThrow();
    expect(placeAfterSignIn("/plan", "", refused)).toBe("/plan");
  });
});

describe("settleAddress (as a page loads)", () => {
  function win(href: string, store = tab()) {
    const url = new URL(href, "https://pocket.test");
    return {
      location: {
        origin: url.origin,
        pathname: url.pathname,
        search: url.search,
        hash: url.hash,
        reload: vi.fn(),
      },
      history: { state: { kept: 1 }, replaceState: vi.fn() },
      sessionStorage: store(),
    };
  }
  const settle = (w: ReturnType<typeof win>) =>
    settleAddress(w as unknown as Window);

  it("moves the records and the search of an old link", () => {
    const w = win("/activity?month=2026-11&q=resto&tx=a");
    settle(w);
    expect(w.history.replaceState).toHaveBeenCalledWith(
      { kept: 1, pocketSearch: "resto" },
      "",
      "/activity?month=2026-11#tx=a",
    );
    expect(w.location.reload).not.toHaveBeenCalled();
  });

  it("goes to the page that answers an account's old address", () => {
    const w = win("/accounts/loans/a");
    settle(w);
    expect(w.history.replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/accounts#loan=a",
    );
    expect(w.location.reload).toHaveBeenCalledOnce();
  });

  it("gives the page a sign-in came back to its search, once", () => {
    const store = tab();
    rememberPlace(() => ({ href: "/activity", q: "resto" }), store);
    settle(win("/connexion?next=%2Factivity", store));
    const w = win("/activity", store);
    settle(w);
    expect(w.history.replaceState).toHaveBeenCalledWith(
      { kept: 1, pocketSearch: "resto" },
      "",
      "/activity",
    );
    const again = win("/activity", store);
    settle(again);
    expect(again.history.replaceState).not.toHaveBeenCalled();
  });

  it("leaves any other address alone", () => {
    for (const href of ["/", "/plan?month=2027-01#line=a", "/ahead#loan-a"]) {
      const w = win(href);
      settle(w);
      expect(w.history.replaceState).not.toHaveBeenCalled();
      expect(w.location.reload).not.toHaveBeenCalled();
    }
  });
});
