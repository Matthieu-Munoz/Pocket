import { brandPocket } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AddButton } from "./add-button";
import { pocketRadius } from "./pocket-shape";

const net = vi.hoisted(() => ({ online: true }));
vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => net.online }));

afterEach(() => {
  net.online = true;
});

describe("AddButton in the sidebar", () => {
  const html = renderToStaticMarkup(
    <AddButton placement="sidebar" label="Ajouter" onClick={() => {}} />,
  );

  it("shows Ajouter and is named Ajouter une dépense", () => {
    expect(html).toContain('aria-label="Ajouter une dépense"');
    expect(html).toMatch(/>Ajouter<\/button>/);
  });

  it("is the 48px wide pocket, its arc a quarter of its height, space.3 from icon to label", () => {
    expect(html).toContain("h-touch-target");
    expect(html).not.toContain("h-button-medium");
    expect(html).toContain(pocketRadius({ topRadius: 12, depth: 12 }));
    expect(html).toContain("gap-3");
    expect(html).toContain("px-4");
  });
});

describe("AddButton as the FAB", () => {
  it("is the 56px brand pocket", () => {
    const html = renderToStaticMarkup(
      <AddButton
        placement="fab"
        label="Ajouter une dépense"
        onClick={() => {}}
      />,
    );
    expect(html).toContain(pocketRadius(brandPocket(56)));
    expect(html).toContain('aria-label="Ajouter une dépense"');
  });
});

describe("AddButton offline (web: online only)", () => {
  it("is disabled and flat, even with somewhere to go", () => {
    net.online = false;
    const html = renderToStaticMarkup(
      <AddButton placement="sidebar" label="Ajouter" href="/add" />,
    );
    expect(html).toMatch(/<button[^>]*disabled/);
    expect(html).not.toContain('href="/add"');
    expect(html).not.toMatch(/\bpress\b/);
  });
});
