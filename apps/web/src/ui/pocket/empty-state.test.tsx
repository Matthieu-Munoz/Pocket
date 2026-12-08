import { brandPocket } from "@pocket/shared";
import { size } from "@pocket/tokens";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { pocketRadius } from "@/ui/system/pocket-shape";
import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  const html = renderToStaticMarkup(
    <EmptyState icon="receipt_long" title="Rien ce mois-ci pour l’instant" />,
  );

  it("draws the 96px brand pocket from the shared proportion", () => {
    const radius = pocketRadius(brandPocket(size.pocketOutline));
    expect(html).toContain(`border-radius:${radius}`);
  });

  it("puts space.4 between the pocket and the headline", () => {
    expect(html).toMatch(/class="[^"]*\bmb-4\b[^"]*size-pocket-outline/);
    expect(html).not.toContain("mb-6");
  });
});

describe("EmptyState symbol (pocket-components § Empty state)", () => {
  it("draws the 40px symbol filled (FILL 1)", () => {
    const html = renderToStaticMarkup(
      <EmptyState icon="receipt_long" title="Rien ce mois-ci pour l’instant" />,
    );
    expect(html).toMatch(
      /--icon-size:2\.5rem;--icon-fill:var\(--icon-fill-selected\)/,
    );
  });
});
