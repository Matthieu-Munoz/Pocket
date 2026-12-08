import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Menu } from "./menu";

vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => false }));

describe("Menu offline (patterns § Web: online only)", () => {
  const html = renderToStaticMarkup(
    <Menu
      items={[
        { label: "Lignes archivées", href: "/plan/archive" },
        { label: "Monter", onSelect() {}, writes: true },
        { label: "Supprimer", onSelect() {}, writes: true, destructive: true },
      ]}
    />,
  );
  const item = (label: string) =>
    new RegExp(`<(a|button)[^>]*>(<span[^>]*>[^<]*</span>)?${label}<`).exec(
      html,
    )?.[0] ?? "";

  it("disables write actions while offline, still focusable so they are announced", () => {
    expect(item("Monter")).toContain('aria-disabled="true"');
    expect(item("Supprimer")).toContain('aria-disabled="true"');
    expect(item("Monter")).not.toMatch(/\sdisabled=""/);
  });

  it("keeps reading actions enabled", () => {
    expect(item("Lignes archivées")).not.toContain("aria-disabled");
  });
});
