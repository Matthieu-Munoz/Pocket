import type { Id } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { noteThisBrowser } from "@/keys/this-browser";
import {
  followSignOut,
  forgetPlaces,
  ownPlaces,
  rememberPlace,
  settleAddress,
  takePlace,
} from "./return-place";
import { placeAfterSignIn } from "./sign-in-place";

const CAMILLE = "camille" as Id;
const LOU = "lou" as Id;

function tab() {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
    size: () => kept.size,
  };
  return () => storage;
}

/** A browser signed in to `pocketId`, as the gate notes it. */
function browser(pocketId: Id | null = CAMILLE) {
  const items = tab();
  if (pocketId) noteThisBrowser({ pocketId, deviceId: "d" as Id }, items());
  return items;
}

const as = (pocketId: Id) => () => Promise.resolve<string>(pocketId);
const nobody = () => Promise.reject(new Error("not asked"));

beforeEach(() => ownPlaces(CAMILLE));

describe("placeAfterSignIn", () => {
  const place = { href: "/activity?month=2026-11#tx=a", q: "resto" };
  const next = "/activity?month=2026-11";

  it("comes back to the record that was open, and keeps its search for the page", async () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => place, store, items);
    expect(await placeAfterSignIn(next, "", as(CAMILLE), store, items)).toBe(
      place.href,
    );
    expect(takePlace(store, items)).toEqual(place);
    expect(takePlace(store, items)).toBeNull();
  });

  it("starts another account on the page alone", async () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => place, store, items);
    expect(await placeAfterSignIn(next, "", as(LOU), store, items)).toBe(next);
    expect(store().size()).toBe(0);
    expect(
      await placeAfterSignIn("/plan", "#line=a", as(LOU), store, items),
    ).toBe("/plan");
    expect(
      await placeAfterSignIn("/activity?q=resto", "", as(LOU), store, items),
    ).toBe("/activity");
    expect(store().size()).toBe(0);
  });

  it("opens the page alone when the account can't be read, or nobody was here", async () => {
    const fails = () => Promise.reject(new Error("offline"));
    expect(
      await placeAfterSignIn("/plan", "#line=a", fails, tab(), browser()),
    ).toBe("/plan");
    expect(
      await placeAfterSignIn("/plan", "#line=a", nobody, tab(), browser(null)),
    ).toBe("/plan");
  });

  it("goes to next alone when another page was kept, asking nothing", async () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => ({ href: "/plan#line=a", q: "" }), store, items);
    const asked = vi.fn(nobody);
    expect(await placeAfterSignIn("/settings", "", asked, store, items)).toBe(
      "/settings",
    );
    expect(asked).not.toHaveBeenCalled();
  });

  it("takes the fragment the browser carried over a redirect", async () => {
    const go = (hash: string) =>
      placeAfterSignIn("/plan", hash, as(CAMILLE), tab(), browser());
    expect(await go("#line=a")).toBe("/plan#line=a");
    expect(await go("#contenu")).toBe("/plan");
  });

  it("gives a next from before its present form", async () => {
    const [store, items] = [tab(), browser()];
    expect(
      await placeAfterSignIn(
        "/activity?q=resto",
        "",
        as(CAMILLE),
        store,
        items,
      ),
    ).toBe("/activity");
    expect(takePlace(store, items)).toEqual({ href: "/activity", q: "resto" });
    expect(
      await placeAfterSignIn("/accounts/pots/a", "", as(CAMILLE), store, items),
    ).toBe("/accounts#pot=a");
  });

  it("opens next when the tab's storage is refused", async () => {
    const refused = () => {
      throw new Error("denied");
    };
    expect(() =>
      rememberPlace(() => ({ href: "/plan", q: "" }), refused, refused),
    ).not.toThrow();
    expect(await placeAfterSignIn("/plan", "", nobody, refused, refused)).toBe(
      "/plan",
    );
  });
});

describe("signing out", () => {
  const place = () => ({ href: "/plan#line=a", q: "" });

  it("forgets the place, and keeps none after", () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(place, store, items);
    expect(store().size()).toBe(1);
    forgetPlaces(store, items);
    rememberPlace(place, store, items);
    expect([store().size(), items().size()]).toEqual([0, 0]);
  });

  it("does in the other tabs too", () => {
    const [store, items] = [tab(), browser()];
    let heard: (e: { key: string | null }) => void = () => {};
    followSignOut({
      addEventListener: (_: string, f: typeof heard) => {
        heard = f;
      },
      sessionStorage: store(),
      localStorage: items(),
    } as unknown as Window);
    rememberPlace(place, store, items);
    heard({ key: "another" });
    expect(store().size()).toBe(1);
    items().removeItem("pocket.keys.here");
    heard({ key: "pocket.keys.here" });
    expect(store().size()).toBe(0);
    // Someone signs in again elsewhere: this tab still shows the page before.
    noteThisBrowser({ pocketId: LOU, deviceId: "d" as Id }, items());
    rememberPlace(place, store, items);
    expect(store().size()).toBe(0);
  });

  it("keeps nothing of a tab another account's sign-in left behind", () => {
    const [store, items] = [tab(), browser(LOU)];
    rememberPlace(place, store, items);
    expect(store().size()).toBe(0);
  });
});

describe("settleAddress (as a page loads)", () => {
  function win(
    href: string,
    { store = tab(), items = browser(), state = { kept: 1 } as object } = {},
  ) {
    const url = new URL(href, "https://pocket.test");
    return {
      location: {
        origin: url.origin,
        pathname: url.pathname,
        search: url.search,
        hash: url.hash,
        reload: vi.fn(),
      },
      history: { state, replaceState: vi.fn() },
      sessionStorage: store(),
      localStorage: items(),
    };
  }
  const settle = (w: ReturnType<typeof win>) =>
    settleAddress(w as unknown as Window);

  it("moves the records and the search of an old link", () => {
    const w = win("/activity?month=2026-11&q=resto&tx=a");
    settle(w);
    expect(w.history.replaceState).toHaveBeenCalledWith(
      { kept: 1, pocketSearch: "resto", pocketOwner: CAMILLE },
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
    const [store, items] = [tab(), browser()];
    rememberPlace(() => ({ href: "/activity", q: "resto" }), store, items);
    settle(win("/connexion?next=%2Factivity", { store, items }));
    const w = win("/activity", { store, items });
    settle(w);
    expect(w.history.replaceState).toHaveBeenCalledWith(
      { kept: 1, pocketSearch: "resto", pocketOwner: CAMILLE },
      "",
      "/activity",
    );
    const again = win("/activity", { store, items });
    settle(again);
    expect(again.history.replaceState).not.toHaveBeenCalled();
  });

  it("gives nothing kept for another Pocket, or once signed out", () => {
    for (const later of [browser(LOU), browser(null)])
      for (const page of ["/activity", "/connexion"]) {
        const store = tab();
        rememberPlace(() => ({ href: page, q: "resto" }), store, browser());
        const w = win(page, { store, items: later });
        settle(w);
        expect(w.history.replaceState).not.toHaveBeenCalled();
        expect(store().size()).toBe(0);
      }
  });

  it("takes the search out of another Pocket's history entry", () => {
    const state = { kept: 1, pocketSearch: "resto", pocketOwner: CAMILLE };
    const same = win("/activity", { state });
    settle(same);
    expect(same.history.replaceState).not.toHaveBeenCalled();
    const other = win("/activity", { state, items: browser(LOU) });
    settle(other);
    expect(other.history.replaceState).toHaveBeenCalledWith(
      { kept: 1 },
      "",
      "/activity",
    );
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
