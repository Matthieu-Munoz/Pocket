import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Dock } from "./dock";

const route = vi.hoisted(() => ({ pathname: "/activity", page: "/activity" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSelectedLayoutSegments: () => route.page.split("/").filter(Boolean),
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
    expect(html.match(/data-dock-marker/g)).toHaveLength(1);
    expect(html).toMatch(
      /<nav aria-label="Navigation principale" class="pocket-dock @container h-dock[^"]*basis-47[^"]*rounded-full px-1/,
    );
    expect(html).toMatch(
      /class="fixed inset-x-4 bottom-\[calc\(--spacing\(4\)\+env\(safe-area-inset-bottom\)\)\][^"]*flex-wrap-reverse[^"]*gap-x-2[^"]*medium:hidden"/,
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

  it("names the other tabs by their label, with a tooltip, never under 44px, a 48px target", () => {
    const others = links(dock()).filter((a) => !a.includes("aria-current"));
    expect(others.map((a) => /aria-label="([^"]*)"/.exec(a)?.[1])).toEqual([
      "Accueil",
      "Plan",
      "Comptes",
    ]);
    for (const a of others) {
      expect(a).toContain("h-12");
      expect(a).toContain("min-w-11");
      // The hit area reaches 48px past a 44px tab (touch-target, coarse pointers).
      expect(a).toContain("touch-target");
      expect(a).toContain("data-tooltip");
    }
  });

  /** The dock's tab cells (li), in order. */
  const cells = (html: string) =>
    (
      html.split('aria-label="Navigation principale"')[1]?.split("</nav>")[0] ??
      ""
    ).match(/<li class="[^"]*"/g) ?? [];

  it("insets a selected first or last pill 12px from the dock's edge: 8px more on that side", () => {
    // Spec § Dock, Inner padding: (64 − 40) ÷ 2 on every side.
    const [home] = cells(dock("/"));
    expect(home).toMatch(/flex-none @min-dock-sm:ps-2"/);
    const accounts = cells(dock("/accounts"))[3];
    expect(accounts).toMatch(/flex-none @min-dock-sm:pe-2"/);
    const activity = cells(dock("/activity"))[1];
    expect(activity).toMatch(/flex-none"/);
    for (const other of cells(dock("/")).slice(1))
      expect(other).toContain("min-w-11 flex-1 basis-0");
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

  it("badges Comptes with the virements à faire, the count in its name (system-components § Badges)", () => {
    const badge = {
      count: 2,
      label: "2",
      spoken: "Comptes, 2 virements à faire",
    };
    const html = renderToStaticMarkup(
      <Dock active="/activity" addHref="/add" badge={badge} />,
    );
    const comptes = links(html).find((a) => a.includes('href="/accounts"'));
    expect(comptes).toContain('aria-label="Comptes, 2 virements à faire"');
    expect(comptes).toMatch(
      /<span aria-hidden="true" data-badge="" class="[^"]*h-badge min-w-badge[^"]*bg-brand[^"]*text-label-small text-on-brand[^"]*absolute -top-1 start-3">2<\/span>/,
    );
    // Selected, the pill keeps its label and the name says the count.
    const selected = renderToStaticMarkup(
      <Dock active="/accounts" addHref="/add" badge={badge} />,
    );
    const pill = links(selected).find((a) => a.includes('href="/accounts"'));
    // The name starts with the visible label (WCAG 2.5.3): no aria-label.
    expect(pill).not.toContain("aria-label=");
    expect(pill).toContain(
      `Comptes</span><span class="sr-only">, 2 virements à faire</span>`,
    );
    expect(pill).toContain(">2</span>");
    // No badge elsewhere.
    expect(links(html).filter((a) => a.includes("data-badge"))).toHaveLength(1);
  });

  it("stays as it is under Add's dialog: the page is still the one below (WR3)", () => {
    const before = dock();
    route.pathname = "/add";
    expect(dock()).toBe(before);
    route.pathname = "/activity";
  });

  it("hides Add on /add's own page, where Add is already open", () => {
    route.pathname = route.page = "/add";
    expect(dock(null as unknown as string)).not.toContain(
      "Ajouter une dépense",
    );
    route.pathname = route.page = "/activity";
  });
});
