import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NavigationShell } from "./navigation-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/activity",
  useSelectedLayoutSegments: () => ["activity"],
  useRouter: () => ({ push() {} }),
}));
vi.mock("@/ui/pocket/use-online", () => ({
  useOnline: () => false,
  reportApiRequest: () => () => {},
}));

describe("NavigationShell offline", () => {
  const html = renderToStaticMarkup(
    <NavigationShell onAdd={() => {}}>
      <p>Contenu</p>
    </NavigationShell>,
  );

  it("keeps every Add button enabled: the save lands in this browser (local-first)", () => {
    const adds =
      html.match(/<button[^>]*aria-label="Ajouter une dépense"[^>]*>/g) ?? [];
    expect(adds).toHaveLength(3); // sidebar, rail, Add beside the dock
    for (const add of adds) {
      expect(add).not.toContain("disabled");
      expect(add).not.toContain("aria-disabled");
    }
  });

  it("names the rail's sync status in a plain tooltip too", () => {
    const rail =
      html.split('aria-label="Navigation principale"')[2]?.split("</nav>")[0] ??
      "";
    expect(rail).toMatch(/data-tooltip[^>]*>Synchronisation, hors ligne</);
  });

  it("puts the sync status directly above App Android, in the sidebar and on the rail", () => {
    const [sidebar = "", rail = ""] = html
      .split('aria-label="Navigation principale"')
      .slice(1);
    for (const nav of [sidebar, rail]) {
      const sync = nav.indexOf("Synchronisation, hors ligne");
      expect(sync).toBeGreaterThan(-1);
      expect(sync).toBeLessThan(nav.indexOf('href="/pocket.apk"'));
      expect(nav.indexOf('href="/pocket.apk"')).toBeLessThan(
        nav.indexOf('href="/settings"'),
      );
    }
  });
});
