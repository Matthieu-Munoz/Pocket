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

  it("gives tonal and text buttons no base", () => {
    for (const variant of ["tonal", "text"] as const) {
      const c = classes(buttonClasses({ variant }));
      expect(c).not.toContain("press");
    }
    expect(classes(buttonClasses({ variant: "tonal" }))).toContain(
      "bg-primary-container",
    );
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
    expect(html).toContain("bg-tertiary-fixed");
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
    expect(html).toContain("bg-brand");
    expect(html).toContain("text-on-brand");
    expect(html).toContain("border-radius:16px 16px 50% 50% / 16px 16px");
  });

  it("takes a group's fill", () => {
    const html = renderToStaticMarkup(
      <PocketShape tone="menthe">x</PocketShape>,
    );
    expect(html).toContain("bg-group-menthe-fill");
    expect(html).toContain("text-group-menthe-on-fill");
  });
});
