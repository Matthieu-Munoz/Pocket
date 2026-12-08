import { describe, expect, it } from "vitest";
import { addOrigin } from "./origin";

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
