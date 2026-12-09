import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dock } from "./dock";

const route = vi.hoisted(() => ({ pathname: "/activity" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push() {} }),
}));

const dock = (active = "/activity") =>
  renderToStaticMarkup(<Dock active={active} addHref="/add" />);

/** The dock's own links, in order. */
const links = (html: string) =>
  (
    html.split('aria-label="Navigation principale"')[1]?.split("</nav>")[0] ??
    ""
  ).match(/<a [^>]*>.*?<\/a>/g) ?? [];

describe("Dock (bars spec § Dock)", () => {
  it("is the main navigation landmark: 64px, fully round, 4px inner padding, below 600px only", () => {
    const html = dock();
    expect(html).toMatch(
      /<nav aria-label="Navigation principale" class="pocket-dock @container h-dock[^"]*rounded-full px-1/,
    );
    expect(html).toMatch(
      /class="fixed inset-x-4 bottom-\[calc\(--spacing\(4\)\+env\(safe-area-inset-bottom\)\)\][^"]*gap-2[^"]*medium:hidden"/,
    );
  });

  it("lists the four destinations: Accueil, Activité, Plan, Comptes", () => {
    const hrefs = links(dock()).map((a) => /href="([^"]*)"/.exec(a)?.[1]);
    expect(hrefs).toEqual(["/", "/activity", "/plan", "/accounts"]);
  });

  it("shows the current tab as the 40px yellow pill with its filled icon and label", () => {
    const current = links(dock()).find((a) =>
      a.includes('aria-current="page"'),
    );
    expect(current).toMatch(
      /class="[^"]*h-dock-indicator[^"]*gap-1\.5[^"]*bg-nav-indicator ps-3 pe-4 text-on-nav-indicator/,
    );
    expect(current).toContain("--icon-fill:var(--icon-fill-selected)");
    expect(current).toMatch(/pocket-dock-label[^"]*">Activité</);
  });

  it("names the other tabs by their label, with a tooltip, 48px or more", () => {
    const others = links(dock()).filter((a) => !a.includes("aria-current"));
    expect(others.map((a) => /aria-label="([^"]*)"/.exec(a)?.[1])).toEqual([
      "Accueil",
      "Plan",
      "Comptes",
    ]);
    for (const a of others) {
      expect(a).toContain("h-12");
      expect(a).toContain("min-w-12");
      expect(a).toContain("data-tooltip");
    }
  });

  it("puts the 56px Add after the dock, its face centred on the dock's line", () => {
    const html = dock();
    const nav = html.indexOf("</nav>");
    const add = html.indexOf('aria-label="Ajouter une dépense"');
    expect(add).toBeGreaterThan(nav);
    expect(html).toMatch(
      /class="flex h-dock items-end[^"]*pb-\[calc\(--spacing\(1\)-var\(--spacing-press-depth\)\)\]"><a[^>]*size-fab/,
    );
  });

  it("lays the 132px fade behind it, solid surface from 62 %", () => {
    expect(dock()).toMatch(
      /aria-hidden="true" class="pointer-events-none fixed inset-x-0 bottom-0[^"]*h-\[calc\(var\(--spacing-scroll-edge-fade\)[^"]*from-surface\/0 to-surface to-62%/,
    );
  });

  it("hides Add on /add, where Add is already open", () => {
    route.pathname = "/add";
    expect(dock(null as unknown as string)).not.toContain(
      "Ajouter une dépense",
    );
    route.pathname = "/activity";
  });
});
