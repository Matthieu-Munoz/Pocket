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

describe("EmptyState lock variant (RC13: the locks' .nil)", () => {
  const html = renderToStaticMarkup(
    <EmptyState
      variant="lock"
      title="Rien ce mois-ci."
      action={<button type="button">Ajouter</button>}
    />,
  );

  it("is a centred sentence in pencil, gap 14, padding 56/16, no pocket", () => {
    expect(html).toContain("justify-items-center");
    expect(html).toContain("gap-empty-state-lock-gap");
    expect(html).toContain("py-empty-state-lock-padding-block");
    expect(html).toContain("px-4");
    expect(html).toContain("text-center");
    expect(html).toContain("text-pencil");
    expect(html).not.toContain("border-radius");
    expect(html).not.toContain("<h2");
  });

  it("writes the sentence in the body size and keeps its one action", () => {
    expect(html).toMatch(
      /<p class="[^"]*text-body-large[^"]*">Rien ce mois-ci\.<\/p>/,
    );
    expect(html).toContain("Ajouter</button>");
  });

  // A body, icon or tone the lock would drop without a word is a type error
  // (typecheck fails on an unused @ts-expect-error if the props loosen).
  it("takes no body, icon or tone: the lock is one sentence", () => {
    const refused = [
      // @ts-expect-error: the lock has no body
      <EmptyState key="b" variant="lock" title="Rien." body="Un détail" />,
      // @ts-expect-error: the lock draws no pocket, so no symbol
      <EmptyState key="i" variant="lock" title="Rien." icon="savings" />,
      // @ts-expect-error: nor a pocket colour
      <EmptyState key="t" variant="lock" title="Rien." tone="mimosa" />,
    ];
    expect(refused).toHaveLength(3);
  });

  it("matches the lock's numbers through the tokens", () => {
    expect(size.emptyStateLockGap).toBe(14);
    expect(size.emptyStateLockPaddingBlock).toBe(56);
  });
});
