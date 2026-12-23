import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { GROUP_COLORS } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AddButton } from "./add-button";
import { Button, buttonClasses } from "./button";
import { PocketShape, pocketRadius } from "./pocket-shape";

const classes = (s: string) => s.split(" ").filter(Boolean);

describe("buttonClasses", () => {
  it("puts the primary pill on the primary base", () => {
    const c = classes(buttonClasses({ variant: "primary" }));
    expect(c).toContain("rounded-full");
    expect(c).toContain("bg-primary");
    expect(c).toContain("press");
    expect(c).toContain("press-base-primary");
  });

  it("keeps a disabled primary flat: no base", () => {
    const c = classes(buttonClasses({ variant: "primary", disabled: true }));
    expect(c).not.toContain("press");
    expect(c.some((x) => x.startsWith("press-base"))).toBe(false);
  });

  it("draws the secondary pill with a primary border on the secondary base", () => {
    const c = classes(buttonClasses({ variant: "secondary" }));
    expect(c).toContain("border-primary");
    expect(c).toContain("bg-field");
    expect(c).toContain("press-base-secondary");
  });

  it("sets a flush text button's label on the column edge: minus its own padding (RC19)", () => {
    const start = classes(buttonClasses({ variant: "text", flush: "start" }));
    expect(start).toContain("-ms-4");
    expect(start).toContain("max-narrow:-ms-3");
    const end = classes(buttonClasses({ variant: "text", flush: "end" }));
    expect(end).toContain("-me-4");
    expect(end).toContain("max-narrow:-me-3");
    expect(
      classes(
        buttonClasses({ variant: "text", size: "object", flush: "start" }),
      ),
    ).toContain("-ms-2.5");
    expect(classes(buttonClasses({ variant: "text" })).join(" ")).not.toMatch(
      /-m[se]-/,
    );
  });

  it("gives tonal and text buttons no base", () => {
    for (const variant of ["tonal", "text"] as const) {
      const c = classes(buttonClasses({ variant }));
      expect(c).not.toContain("press");
    }
    expect(classes(buttonClasses({ variant: "tonal" }))).toContain(
      "bg-primary-container",
    );
  });

  it("recolours a text button for a brand surface (pocket-controls § On a brand surface)", () => {
    const c = classes(buttonClasses({ variant: "text", tone: "onBrand" }));
    expect(c).toContain("text-on-brand");
    expect(c).toContain("focus-visible:outline-on-brand");
    expect(c).not.toContain("text-primary");
    // Still a text button: no base, the touch target of its own.
    expect(c).not.toContain("press");
    expect(c).toContain("touch-target");
  });

  it("keeps the on-brand label readable when disabled", () => {
    const c = classes(
      buttonClasses({ variant: "text", tone: "onBrand", disabled: true }),
    );
    expect(c).toContain("disabled:text-on-brand/38");
    expect(c).not.toContain("disabled:text-on-surface/38");
  });

  it("a muted text button: `onSurfaceVariant` (a pending row's _Ignorer_)", () => {
    const c = classes(buttonClasses({ variant: "text", tone: "muted" }));
    expect(c).toContain("text-on-surface-variant");
    expect(c).not.toContain("text-primary");
    expect(c).toContain("disabled:text-on-surface/38");
    expect(c).toContain("touch-target");
    // Pills ignore it.
    expect(
      classes(buttonClasses({ variant: "tonal", tone: "muted" })),
    ).toContain("text-on-primary-container");
  });

  it("ignores the on-brand tone on pills: a pill never goes on the brand card", () => {
    const c = classes(buttonClasses({ variant: "primary", tone: "onBrand" }));
    expect(c).toContain("bg-primary");
    expect(c).not.toContain("text-on-brand");
  });

  it("no longer morphs: pills stay pills", () => {
    expect(classes(buttonClasses({ variant: "primary" }))).not.toContain(
      "morph",
    );
  });
});

describe("Button", () => {
  it("marks write buttons so offline styles can flatten them", () => {
    const html = renderToStaticMarkup(<Button writes>Enregistrer</Button>);
    expect(html).toContain("data-writes");
    expect(html).toContain("press-base-primary");
  });

  it("renders the on-brand text button with its tone", () => {
    const html = renderToStaticMarkup(
      <Button variant="text" tone="onBrand">
        Prendre sur une autre ligne
      </Button>,
    );
    expect(html).toContain("text-on-brand");
  });

  it("renders a disabled button flat", () => {
    const html = renderToStaticMarkup(<Button disabled>Continuer</Button>);
    expect(html).toContain("disabled");
    expect(html).not.toMatch(/\bpress\b/);
  });
});

describe("AddButton", () => {
  it("is the pocket on the primary base, named by its label", () => {
    const html = renderToStaticMarkup(
      <AddButton
        label="Ajouter une dépense"
        placement="fab"
        onClick={() => {}}
      />,
    );
    expect(html).toContain('aria-label="Ajouter une dépense"');
    expect(html).toContain("press-base-primary");
    expect(html).toContain("bg-hero-swipe");
  });

  it("shows its label in the sidebar", () => {
    const html = renderToStaticMarkup(
      <AddButton label="Ajouter" placement="sidebar" href="/add" />,
    );
    expect(html).toContain("Ajouter");
    expect(html).toContain('href="/add"');
  });

  it("is disabled and flat with nothing to do", () => {
    const html = renderToStaticMarkup(
      <AddButton label="Ajouter" placement="sidebar" />,
    );
    expect(html).toContain("disabled");
    expect(html).not.toMatch(/\bpress\b/);
  });
});

describe("PocketShape", () => {
  it("rounds like pocketPath: flat top corners, an elliptical bottom", () => {
    expect(pocketRadius({ topRadius: 16, depth: 40 })).toBe(
      "16px 16px 50% 50% / 16px 16px 40px 40px",
    );
  });

  it("paints the tone before it has measured itself", () => {
    const html = renderToStaticMarkup(
      <PocketShape tone="brand">Reste à dépenser</PocketShape>,
    );
    expect(html).toContain("bg-(--tone)");
    expect(html).toContain("--tone:var(--color-brand)");
    expect(html).toContain("--on-tone:var(--color-on-brand)");
    expect(html).toContain("border-radius:16px 16px 50% 50% / 16px 16px");
  });

  it("takes a group's fill", () => {
    const html = renderToStaticMarkup(
      <PocketShape tone="menthe">x</PocketShape>,
    );
    expect(html).toContain("--tone:var(--color-group-menthe-fill)");
    expect(html).toContain("--on-tone:var(--color-group-menthe-on-fill)");
  });

  // Nothing else would notice a tone whose token doesn't exist.
  it("names tokens that exist, for every tone", () => {
    const css = readFileSync(
      createRequire(import.meta.url).resolve("@pocket/tokens/css"),
      "utf8",
    );
    for (const tone of ["brand", "object", ...GROUP_COLORS] as const) {
      const html = renderToStaticMarkup(
        <PocketShape tone={tone}>x</PocketShape>,
      );
      const names = [...html.matchAll(/tone:var\((--color-[a-z-]+)\)/g)];
      expect(names).toHaveLength(2);
      for (const [, name] of names) expect(css).toContain(`  ${name}: #`);
    }
  });
});
