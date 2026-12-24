import type { Id } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HERE,
  ownEntries,
  placeOnScreen,
  searchOfEntry,
  writeEntry,
} from "./entry";
import {
  followSignOut,
  forgetPlaces,
  keptPlace,
  rememberPlace,
  settleAddress,
} from "./return-place";
import { placeAfterSignIn } from "./sign-in-place";

const CAMILLE = "camille" as Id;
const LOU = "lou" as Id;
const ID = "01939a00-0000-7000-8000-0000000000aa";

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

/** A browser signed in to `pocketId`, as `ownEntries` notes it. */
function browser(pocketId: Id | null = CAMILLE) {
  const items = tab();
  if (pocketId) items().setItem(HERE, pocketId);
  return items;
}

type Entry = { href: string; state: Record<string, unknown> | null };

/** A page of the site: its history, its storage and what it listens to. */
function open(
  href: string,
  {
    state = null as Entry["state"],
    before = [] as Entry[],
    store = tab(),
    items = browser(),
    load = {} as { type?: string; redirectCount?: number },
  } = {},
) {
  const entries = [...before, { href, state }];
  let at = entries.length - 1;
  const heard = new Map<string, ((e: object) => void)[]>();
  const tell = (name: string, event: object) => {
    for (const f of heard.get(name) ?? []) f(event);
  };
  const now = () => entries[at] as Entry;
  const url = () => new URL(now().href, "https://pocket.test");
  const write = (state: Entry["state"], href?: string) => ({
    state,
    href: href ?? now().href,
  });
  const page = {
    location: {
      get pathname() {
        return url().pathname;
      },
      get search() {
        return url().search;
      },
      get hash() {
        return url().hash;
      },
      reload: vi.fn(),
    },
    history: {
      get state() {
        return now().state;
      },
      pushState(state: Entry["state"], _: string, href?: string) {
        entries.splice(at + 1, Infinity, write(state, href));
        at++;
      },
      replaceState(state: Entry["state"], _: string, href?: string) {
        entries[at] = write(state, href);
      },
    },
    sessionStorage: store(),
    localStorage: items(),
    addEventListener: (name: string, f: (e: object) => void) =>
      heard.set(name, [...(heard.get(name) ?? []), f]),
    back() {
      at--;
      tell("popstate", {});
    },
    forward() {
      at++;
      tell("popstate", {});
    },
    tell,
    entries,
  };
  vi.stubGlobal("window", page);
  vi.stubGlobal("performance", {
    getEntriesByType: () => [{ type: "navigate", redirectCount: 0, ...load }],
  });
  settleAddress();
  return page;
}

const as = (pocketId: Id) => () => Promise.resolve<string>(pocketId);
const nobody = () => Promise.reject(new Error("not asked"));

beforeEach(() => {
  open("/");
  ownEntries(CAMILLE);
});
afterEach(() => vi.unstubAllGlobals());

describe("placeAfterSignIn", () => {
  const place = { href: "/activity?month=2026-11#tx=a", q: "resto" };
  const next = "/activity?month=2026-11";

  it("comes back to the record that was open, and keeps its search for the page", async () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => place, store, items);
    expect(await placeAfterSignIn(next, "", as(CAMILLE), store, items)).toBe(
      place.href,
    );
    expect(keptPlace(store, items)).toMatchObject(place);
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
      await placeAfterSignIn("/activity", "#q=resto", as(LOU), store, items),
    ).toBe("/activity");
    expect(store().size()).toBe(0);
  });

  it("opens the page alone when nobody was here", async () => {
    expect(
      await placeAfterSignIn("/plan", "#line=a", nobody, tab(), browser(null)),
    ).toBe("/plan");
  });

  it("opens the page alone, the place forgotten, when the account can't be read in time", async () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => place, store, items);
    const fails = () => Promise.reject(new Error("offline"));
    expect(await placeAfterSignIn(next, "", fails, store, items)).toBe(next);
    expect(store().size()).toBe(0);
    rememberPlace(() => place, store, items);
    vi.useFakeTimers();
    try {
      const hangs = () => new Promise<string>(() => {});
      const going = placeAfterSignIn(next, "", hangs, store, items);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await going).toBe(next);
    } finally {
      vi.useRealTimers();
    }
    expect(store().size()).toBe(0);
  });

  it("keeps a part of the page for anyone, a record for its account only", async () => {
    const go = (hash: string, who = LOU) =>
      placeAfterSignIn("/ahead", hash, as(who), tab(), browser());
    expect(await go("#lines")).toBe("/ahead#lines");
    expect(await go(`#pot-${ID}`)).toBe("/ahead");
    expect(await go(`#pot-${ID}`, CAMILLE)).toBe(`/ahead#pot-${ID}`);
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
    expect(await go(`#pot-${ID}`)).toBe(`/plan#pot-${ID}`);
  });

  it("opens what a link from before named, its search kept for the page", async () => {
    const [store, items] = [tab(), browser()];
    const go = (hash: string) =>
      placeAfterSignIn("/activity", hash, as(CAMILLE), store, items);
    expect(await go("#q=resto")).toBe("/activity");
    expect(keptPlace(store, items)).toMatchObject({
      href: "/activity",
      q: "resto",
    });
    expect(await go("#tx=a&q=resto")).toBe("/activity#tx=a");
    expect(keptPlace(store, items)).toMatchObject({
      href: "/activity#tx=a",
      q: "resto",
    });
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
    // The page mounts again before it leaves.
    ownEntries(CAMILLE, items);
    rememberPlace(place, store, items);
    expect([store().size(), items().size()]).toEqual([0, 0]);
  });

  it("does in the other tabs too", () => {
    const [store, items] = [tab(), browser()];
    const page = open("/plan#line=a", { store, items });
    followSignOut();
    ownEntries(CAMILLE);
    rememberPlace(place);
    page.tell("storage", { key: "another" });
    expect(store().size()).toBe(1);
    items().removeItem(HERE);
    page.tell("storage", { key: HERE });
    expect(store().size()).toBe(0);
    // Someone signs in again elsewhere: this tab still shows the page before.
    items().setItem(HERE, LOU);
    page.tell("storage", { key: HERE });
    ownEntries(CAMILLE);
    rememberPlace(place);
    expect(store().size()).toBe(0);
  });

  it("keeps nothing of a tab another account's sign-in left behind", () => {
    const [store, items] = [tab(), browser(LOU)];
    rememberPlace(place, store, items);
    expect(store().size()).toBe(0);
  });
});

describe("settleAddress (as a page loads)", () => {
  it("moves the records and the search of an old link", () => {
    open("/activity?month=2026-11&q=resto&tx=a");
    expect(placeOnScreen()).toEqual({
      href: "/activity?month=2026-11#tx=a",
      q: "resto",
    });
  });

  it("goes to the page that answers an account's old address", () => {
    const page = open("/accounts/loans/a");
    expect(page.entries).toHaveLength(1);
    expect(page.entries[0]?.href).toBe("/accounts#loan=a");
    expect(page.location.reload).toHaveBeenCalledOnce();
  });

  it("gives the page a sign-in came back to its search, once", async () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => ({ href: "/activity", q: "resto" }), store, items);
    open("/connexion?next=%2Factivity", { store, items });
    await placeAfterSignIn("/activity", "", as(CAMILLE), store, items);
    open("/activity", { store, items });
    expect(searchOfEntry()).toBe("resto");
    open("/activity", { store, items });
    expect(searchOfEntry()).toBe("");
  });

  it("gives nothing kept before a sign-in that read its account", () => {
    const [store, items] = [tab(), browser()];
    rememberPlace(() => ({ href: "/activity", q: "resto" }), store, items);
    open("/activity", { store, items });
    ownEntries(LOU);
    expect(searchOfEntry()).toBe("");
    expect(store().size()).toBe(0);
  });

  it("what a sign-in came back to is never another account's", async () => {
    for (const place of [
      { href: "/activity", q: "resto" },
      { href: "/activity#tx=a", q: "" },
    ]) {
      const [store, items] = [tab(), browser()];
      open("/");
      ownEntries(CAMILLE);
      rememberPlace(() => place, store, items);
      await placeAfterSignIn("/activity", "", as(CAMILLE), store, items);
      open(place.href, { store, items });
      expect(placeOnScreen()).toEqual(place);
      ownEntries(LOU);
      expect(placeOnScreen()).toEqual({ href: "/activity", q: "" });
    }
  });

  it("gives nothing kept for another Pocket, or once signed out", () => {
    for (const later of [LOU, null])
      for (const page of ["/activity", "/connexion"]) {
        const store = tab();
        open("/");
        ownEntries(CAMILLE);
        rememberPlace(() => ({ href: page, q: "resto" }), store, browser());
        open(page, { store, items: browser(later) });
        expect(searchOfEntry()).toBe("");
        expect(store().size()).toBe(0);
      }
  });
});

describe("a history entry is its Pocket's", () => {
  const searched = (of?: string): Entry => ({
    href: "/activity#tx=a",
    state: { kept: 1, pocketSearch: "resto", ...(of && { pocketOwner: of }) },
  });
  const theirs = { href: "/activity#tx=a", q: "resto" };
  const page = { href: "/activity", q: "" };
  const back = { type: "back_forward" };

  it("come back to by its own account, it is as it was", () => {
    const at = open("/activity#tx=b", {
      ...{ state: searched(CAMILLE).state, before: [searched(CAMILLE)] },
      load: back,
    });
    ownEntries(CAMILLE);
    expect(placeOnScreen()).toEqual({ href: "/activity#tx=b", q: "resto" });
    at.back();
    expect(placeOnScreen()).toEqual(theirs);
  });

  it("another account, or nobody's entry: the page alone, on each step back", () => {
    for (const of of [CAMILLE, undefined])
      for (const items of [browser(LOU), browser(CAMILLE), browser(null)]) {
        const one = searched(of);
        const at = open(one.href, {
          ...{ state: one.state, before: [one], load: back, items },
        });
        // The session is another's than the browser noted last.
        ownEntries(LOU);
        expect(placeOnScreen()).toEqual(page);
        at.back();
        expect(placeOnScreen()).toEqual(page);
        for (const { href, state } of at.entries) {
          expect(href).toBe("/activity");
          expect(state).toEqual(expect.objectContaining({ kept: 1 }));
          expect(state?.pocketSearch).toBeUndefined();
        }
      }
  });

  it("isn't read before the page is through the gate either", () => {
    for (const items of [browser(LOU), browser(null)]) {
      open("/activity#tx=a", {
        ...{ state: searched(CAMILLE).state, load: back, items },
      });
      expect(placeOnScreen()).toEqual(page);
    }
  });

  it("an old address come back to by another account is its page", () => {
    const at = open("/plan?line=a", { load: back, items: browser(LOU) });
    expect(at.entries[0]?.href).toBe("/plan");
  });

  it("every entry the router or the app writes says its Pocket", () => {
    const at = open("/plan", { items: browser(null) });
    ownEntries(CAMILLE);
    window.history.pushState({ router: 1 }, "", "/plan#line=a");
    writeEntry({ href: "/activity", q: "resto" });
    expect(at.entries.map((e) => e.state?.pocketOwner)).toEqual([
      CAMILLE,
      CAMILLE,
      CAMILLE,
    ]);
    at.back();
    expect(placeOnScreen().href).toBe("/plan#line=a");
  });

  it("a link opened before the account is known holds its record", () => {
    open("/plan#line=a", { items: browser(null) });
    expect(placeOnScreen().href).toBe("/plan#line=a");
    ownEntries(LOU);
    expect(placeOnScreen().href).toBe("/plan#line=a");
  });

  it("sent on by the sign-in page, a record is the Pocket's that was here", () => {
    const load = { redirectCount: 1 };
    for (const [items, href] of [
      [browser(CAMILLE), "/plan#line=a"],
      [browser(LOU), "/plan"],
      [browser(null), "/plan"],
    ] as const) {
      open("/plan#line=a", { items, load });
      ownEntries(CAMILLE);
      expect(placeOnScreen().href).toBe(href);
    }
    open("/settings#appareils", { items: browser(null), load });
    expect(placeOnScreen().href).toBe("/settings#appareils");
  });

  it("a fragment typed over the page is this account's, on the same page", () => {
    const at = open("/activity");
    ownEntries(CAMILLE);
    window.history.pushState({ router: 1, pocketSearch: "resto" }, "", "#tx=a");
    at.entries.push({ href: "/activity#tx=b", state: null });
    at.forward();
    expect(placeOnScreen()).toEqual({ href: "/activity#tx=b", q: "" });
    expect(window.history.state).toEqual({ router: 1, pocketOwner: CAMILLE });
  });

  it("a page the browser kept whole starts again for another account", () => {
    const items = browser();
    const at = open("/plan", { items });
    ownEntries(CAMILLE);
    at.tell("pageshow", { persisted: true });
    expect(at.location.reload).not.toHaveBeenCalled();
    items().setItem(HERE, LOU);
    at.tell("pageshow", { persisted: true });
    expect(at.location.reload).toHaveBeenCalledOnce();
  });

  it("nor does one that shows no budget", () => {
    const at = open("/confidentialite");
    at.tell("pageshow", { persisted: true });
    expect(at.location.reload).not.toHaveBeenCalled();
  });

  it("a page signed out of starts again, whoever is here", () => {
    const at = open("/plan");
    ownEntries(CAMILLE);
    forgetPlaces();
    at.tell("pageshow", { persisted: true });
    expect(at.location.reload).toHaveBeenCalledOnce();
  });
});
