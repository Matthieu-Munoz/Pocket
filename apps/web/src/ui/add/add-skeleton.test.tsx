// Add while its chunk or the store loads (findings ledger RW14, RC12).
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AddSkeleton } from "./add-skeleton";

describe("AddSkeleton", () => {
  const out = renderToStaticMarkup(<AddSkeleton />);
  it("draws screen 1 still: the amount, the segmented row, the keypad", () => {
    expect(out).toContain('data-skeleton=""');
    expect(out).toContain("data-amount-block");
    expect(out).toContain("data-segmented-block");
    expect(out.match(/data-key-block/g)?.length).toBe(14);
  });
  it("has role=status with words for a screen reader", () => {
    expect(out).toMatch(/role="status"[^>]*>Ouverture…</);
  });
  it("is the fallback of the page, the dialog and the store's gate", () => {
    const at = (path: string) =>
      readFileSync(new URL(path, import.meta.url), "utf8");
    expect(at("../../app/(app)/add/page.tsx")).toContain(
      "fallback={<AddSkeleton",
    );
    expect(at("../../app/(app)/@modal/(.)add/page.tsx")).toContain(
      "fallback={<AddSkeleton",
    );
    expect(at("./add-on-store.tsx")).toContain("fallback={<AddSkeleton");
    expect(at("../../app/(app)/add/page.tsx")).not.toContain("fallback={null}");
  });
});
