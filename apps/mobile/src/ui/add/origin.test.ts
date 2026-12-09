import { describe, expect, it } from "vitest";
import { addExit, addOrigin } from "./origin";

describe("addOrigin (patterns § After saving)", () => {
  it("the launcher shortcut (nothing under Add) lands on Home", () => {
    expect(addOrigin({ index: 0, routes: [{ name: "add" }] })).toBe("home");
    expect(addOrigin(undefined)).toBe("home");
  });

  it("Home under Add, also before the tabs have a state of their own", () => {
    expect(
      addOrigin({
        index: 1,
        routes: [
          {
            name: "(tabs)",
            state: {
              index: 0,
              routes: [{ name: "index" }, { name: "activity" }],
            },
          },
          { name: "add" },
        ],
      }),
    ).toBe("home");
    expect(
      addOrigin({ index: 1, routes: [{ name: "(tabs)" }, { name: "add" }] }),
    ).toBe("home");
  });

  it("Activity, Plan, Comptes or a pushed screen are elsewhere", () => {
    expect(
      addOrigin({
        index: 1,
        routes: [
          {
            name: "(tabs)",
            state: {
              index: 1,
              routes: [{ name: "index" }, { name: "activity" }],
            },
          },
          { name: "add" },
        ],
      }),
    ).toBe("other");
    expect(
      addOrigin({
        index: 2,
        routes: [
          { name: "(tabs)" },
          { name: "transaction/[id]" },
          { name: "add" },
        ],
      }),
    ).toBe("other");
  });
});

describe("the launcher shortcut on a warm start (add.md:20, U6)", () => {
  const overActivity = {
    index: 1,
    routes: [
      {
        name: "(tabs)",
        state: { index: 1, routes: [{ name: "index" }, { name: "activity" }] },
      },
      { name: "add" },
    ],
  };
  it("over Activity or Plan, it lands on Home like the cold start: no snackbar", () => {
    expect(addOrigin(overActivity, { shortcut: true })).toBe("home");
    expect(addOrigin(overActivity)).toBe("other");
  });
  it("leaves to Home; the Add button goes back where it came from", () => {
    expect(addExit({ shortcut: true, canGoBack: true })).toBe("dismissToHome");
    expect(addExit({ shortcut: true, canGoBack: false })).toBe("replaceHome");
    expect(addExit({ shortcut: false, canGoBack: true })).toBe("back");
    expect(addExit({ shortcut: false, canGoBack: false })).toBe("replaceHome");
  });
});
