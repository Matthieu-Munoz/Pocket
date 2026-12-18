import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SUBSCRIPTIONS_ROUTE } from "./row-tap";

const source = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

describe("Abonnements from the line editor (RC26)", () => {
  it("is the Plan tab's view", () => {
    expect(SUBSCRIPTIONS_ROUTE).toEqual({
      pathname: "/plan",
      params: { view: "subscriptions" },
    });
  });

  it("the editor's link dismisses down to the tabs, never stacks them again", () => {
    const editor = source("../plan/LineEditorScreen.tsx");
    expect(editor).toMatch(/router\.dismissTo\(SUBSCRIPTIONS_ROUTE\)/);
    expect(editor).not.toMatch(
      /router\.(navigate|push)\(\s*SUBSCRIPTIONS_ROUTE/,
    );
  });

  it("Back on the page goes to Plan's lines, not GO_BACK through the tabs", () => {
    const page = source("./SubscriptionsScreen.tsx");
    expect(page).not.toMatch(/router\.back\(\)/);
  });
});
