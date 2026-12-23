import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dialog } from "./dialog";
import { Menu } from "./menu";
import { PlainTooltip } from "./tooltip";

vi.mock("next/navigation", () => ({
  usePathname: () => "/plan",
  useSelectedLayoutSegments: () => ["plan"],
  useRouter: () => ({ push() {} }),
}));

describe("containers use the motion book's classes (06 § Containers)", () => {
  it("animates the dialog with .pocket-dialog", () => {
    const html = renderToStaticMarkup(
      <Dialog open onClose={() => {}} title="Supprimer la ligne ?" />,
    );
    expect(html).toMatch(/<dialog[^>]*class="[^"]*\bpocket-dialog\b/);
  });

  it("animates the tooltip with .pocket-tooltip, no Tailwind default curve or raw delay", () => {
    const html = renderToStaticMarkup(<PlainTooltip label="Plus d’actions" />);
    expect(html).toContain("pocket-tooltip");
    expect(html).not.toMatch(/transition-opacity|delay-\d|group-hover/);
    // it scales from the edge next to its trigger
    expect(html).toContain("origin-top-left");
  });

  it("staggers menu items through --i", () => {
    const html = renderToStaticMarkup(
      <Menu
        items={[
          { label: "Monter", onSelect() {} },
          { label: "Descendre", onSelect() {} },
          { label: "Supprimer", onSelect() {}, destructive: true },
        ]}
      />,
    );
    const items = html.match(/<button[^>]*role="menuitem"[^>]*>/g) ?? [];
    expect(items).toHaveLength(3);
    expect(items.map((b) => /--i:(\d+)/.exec(b)?.[1])).toEqual(["0", "1", "2"]);
  });
});

describe("Menu", () => {
  it("shows the trigger's name in a plain tooltip (every icon-only button on web)", () => {
    const html = renderToStaticMarkup(
      <Menu items={[{ label: "Monter", onSelect() {} }]} />,
    );
    const trigger = html.slice(0, html.indexOf('role="menu"'));
    expect(trigger).toMatch(/pocket-tooltip[^>]*>Plus d’actions</);
  });
});
