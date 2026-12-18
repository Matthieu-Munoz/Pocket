// The small top app bar (system-components § Top app bars; AUDIT RC3:
// WP-01, WX1, WM3, WS-13). Compact: it bleeds across the page's 16px
// padding, so its title (or its back arrow's glyph) starts on the column
// edge; the back arrow is in the compact row only; titles wrap by words.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TopAppBar } from "./top-app-bar";

/** The two rows: [compact, medium and up]. */
function rows(html: string): [string, string] {
  const at = html.indexOf('<div class="hidden');
  return [html.slice(0, at), html.slice(at)];
}

describe("TopAppBar", () => {
  it("bleeds the compact row across the page padding, title on the 16px edge", () => {
    const [compact] = rows(
      renderToStaticMarkup(<TopAppBar title="Rapports" />),
    );
    expect(compact).toMatch(/class="app-bar-scrolled[^"]*\s-mx-4\s/);
    // 16px from the screen edge: the row's own start padding, nothing more.
    expect(compact).toMatch(/class="app-bar-scrolled[^"]*\sps-4\s/);
    expect(compact).not.toMatch(/ps-3/);
  });

  it("shows back in the compact row only, its glyph on the 16px edge", () => {
    const html = renderToStaticMarkup(
      <TopAppBar
        title="Abonnements"
        back={{ href: "/plan", label: "Retour au plan" }}
      />,
    );
    const [compact, wide] = rows(html);
    expect(compact).toContain('aria-label="Retour au plan"');
    expect(compact).toContain('href="/plan"');
    // 8px of padding + the 40px button's 8px inset = 16.
    expect(compact).toMatch(/class="app-bar-scrolled[^"]*\sps-2"/);
    expect(wide).not.toContain("Retour au plan");
    // Nothing before the title on the wide row: it sits on the column edge.
    expect(wide).toMatch(
      /^<div class="hidden[^"]*"><div class="min-w-0 flex-1"><h1/,
    );
  });

  it("wraps titles by words only, never anywhere", () => {
    const html = renderToStaticMarkup(
      <TopAppBar
        title="Abonnements"
        back={{ href: "/plan", label: "Retour" }}
      />,
    );
    expect(html).not.toContain("wrap-anywhere");
    expect(html).not.toContain("break-all");
    expect(html).toMatch(/<h1 class="[^"]*max-compact-small:whitespace-normal/);
  });

  it("at 200 % zoom breaks a word longer than its room rather than cut it", () => {
    // 195px: the back arrow and an action leave _Abonnements_ about 83px.
    const html = renderToStaticMarkup(
      <TopAppBar
        title="Abonnements"
        back={{ href: "/plan", label: "Retour" }}
      />,
    );
    expect(html).toMatch(/<h1 class="[^"]*max-narrow:wrap-break-word/);
    // Zoom only: from 300px the word keeps whole (truncate's ellipsis).
    expect(html).not.toMatch(/<h1 class="[^"]*(?<!:)wrap-break-word/);
  });
});
