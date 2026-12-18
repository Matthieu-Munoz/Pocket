// The editor while its chunk loads (findings ledger WT16, RC12).
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EditorSkeleton } from "./editor-skeleton";

describe("EditorSkeleton", () => {
  const out = renderToStaticMarkup(<EditorSkeleton />);
  it("is still: the editor's bar and its amount as blocks, hidden from a reader", () => {
    expect(out).toContain('data-skeleton=""');
    expect(out).toMatch(/aria-hidden="true"[^>]*data-skeleton/);
    expect(out).toContain("min-h-14");
    expect(out).toContain("h-16");
  });
  it("says it is opening, to a screen reader only", () => {
    expect(out).toMatch(/<p class="sr-only" role="status">Ouverture…<\/p>/);
  });
  it("is Activité's editor fallback, not a bare sentence", () => {
    const screen = readFileSync(
      new URL("../../app/(app)/activity/activity-screen.tsx", import.meta.url),
      "utf8",
    );
    expect(screen).toContain("<Suspense fallback={<EditorSkeleton />}>");
    // The empty month is the locks' .nil (WT12).
    expect(screen).toMatch(/<EmptyState[\s\S]*?variant="lock"/);
  });
});
