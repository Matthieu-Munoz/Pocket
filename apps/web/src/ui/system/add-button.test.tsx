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

describe("AddButton extended, the compact FAB (pocket-controls § Add button)", () => {
  const extended = renderToStaticMarkup(
    <AddButton placement="fab" extended onClick={() => {}} />,
  );
  const collapsed = renderToStaticMarkup(
    <AddButton placement="fab" extended collapsed onClick={() => {}} />,
  );

  it("is the wide pocket with add and Dépense: top corners 16, depth a quarter of 56", () => {
    expect(extended).toContain(pocketRadius({ topRadius: 16, depth: 14 }));
    expect(extended).toMatch(/>Dépense</);
    expect(extended).toContain('aria-label="Ajouter une dépense"');
    expect(extended).toContain("h-fab");
  });

  it("collapses to the 56px brand pocket, the label folded away and faded", () => {
    expect(collapsed).toContain(pocketRadius(brandPocket(56)));
    expect(collapsed).toContain("grid-cols-[0fr]");
    expect(collapsed).toContain("opacity-0");
    expect(extended).toContain("grid-cols-[1fr]");
  });

  it("moves its width on spatial-default and fades the label on effects-fast", () => {
    expect(extended).toContain("duration-(--duration-spatial-default)");
    expect(extended).toContain("duration-(--duration-effects-fast)");
  });

  it("names itself in a tooltip only when the label is folded away", () => {
    expect(extended).not.toContain("data-tooltip");
    expect(collapsed).toContain("data-tooltip");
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

describe("AddButton tooltip (system-components § Tooltips)", () => {
  const tooltip = (html: string) =>
    /<span([^>]*data-tooltip[^>]*)>([^<]*)<\/span>/.exec(html);

  it("names the icon-only pocket in a plain tooltip, hidden from screen readers", () => {
    const t = tooltip(
      renderToStaticMarkup(<AddButton placement="fab" onClick={() => {}} />),
    );
    expect(t?.[2]).toBe("Ajouter une dépense");
    expect(t?.[1]).toContain('aria-hidden="true"');
  });

  it("gives the labelled sidebar button no tooltip while online", () => {
    const html = renderToStaticMarkup(
      <AddButton placement="sidebar" onClick={() => {}} />,
    );
    expect(tooltip(html)).toBeNull();
  });

  it("offline: stays focusable, aria-disabled, and explains itself in its tooltip", () => {
    net.online = false;
    for (const placement of ["fab", "sidebar"] as const) {
      const html = renderToStaticMarkup(
        <AddButton placement={placement} onClick={() => {}} />,
      );
      const button = /<button[^>]*>/.exec(html)?.[0] ?? "";
      expect(button).toContain('aria-disabled="true"');
      expect(button).not.toMatch(/\sdisabled=""/);
      const t = tooltip(html);
      expect(t?.[2]).toBe("Disponible en ligne");
      const id = /aria-describedby="([^"]+)"/.exec(button)?.[1];
      expect(id).toBeTruthy();
      expect(t?.[1]).toContain(`id="${id}"`);
      expect(t?.[1]).not.toContain("aria-hidden");
    }
  });
});
