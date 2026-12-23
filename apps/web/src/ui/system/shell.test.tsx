import type { MonthKey } from "@pocket/shared";
import { newId, POCKET_GLYPH } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { showPendingBadge } from "@/ui/bars/pending-badge";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { PlanSummaryFigures } from "@/ui/plan/plan-summary";
import { EmptyState } from "@/ui/pocket/empty-state";
import { NavigationShell } from "./navigation-shell";
import { TOOLTIPS_END } from "./tooltip";
import { TopAppBar } from "./top-app-bar";
import { glyphParts, PocketGlyph, Wordmark } from "./wordmark";

const route = vi.hoisted(() => ({ pathname: "/plan", page: "/plan" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSelectedLayoutSegments: () => route.page.split("/").filter(Boolean),
  useRouter: () => ({ push() {} }),
}));

describe("NavigationShell", () => {
  const html = renderToStaticMarkup(
    <NavigationShell>
      <p>Contenu</p>
    </NavigationShell>,
  );

  it("marks the current destination with the yellow indicator", () => {
    expect(html).toMatch(
      /aria-current="page"[^>]*class="[^"]*bg-nav-indicator text-on-nav-indicator/,
    );
    expect(html).not.toContain("bg-secondary-container text-on-secondary");
  });

  it("puts the wordmark in Encre in the sidebar header", () => {
    expect(html).toContain("fill-primary");
  });

  it("has the pocket Add button: Ajouter in the sidebar, the FAB elsewhere, one name", () => {
    expect(html).toMatch(/<button[^>]*>.*?Ajouter<\/button>/);
    // Sidebar and rail: named Ajouter une dépense, the sidebar's showing
    // Ajouter. Without anywhere to go, the dock has no Add.
    expect(html.split('aria-label="Ajouter une dépense"')).toHaveLength(3);
  });

  it("heads the sidebar with the pocket mark, bar included, and the wordmark, at 20px", () => {
    const header = html.slice(
      html.indexOf('id="barre-laterale"'),
      html.indexOf("Masquer la barre latérale"),
    );
    expect(header).toMatch(/<svg[^>]*class="[^"]*size-wordmark-sidebar/);
    expect(header).toContain("fill-hero-swipe");
    expect(header).toContain("h-wordmark-sidebar");
  });

  it("shows the skip link as a tonal button", () => {
    const skip = /<a href="#contenu" class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(skip).toContain("bg-primary-container");
    expect(skip).toContain("text-on-primary-container");
  });

  it("offers the Android APK: sidebar and rail (the phone has it in Réglages)", () => {
    // Plain download links (not client routes); none in the bottom bar.
    const links = html.match(/<a [^>]*href="\/pocket\.apk"[^>]*>/g) ?? [];
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toContain('download=""');
    expect(html).toContain("App Android");
    expect(html.indexOf('href="/pocket.apk"')).toBeLessThan(
      html.indexOf('href="/settings"'),
    );
    expect(html).not.toContain("Télécharger l’appli Android");
  });

  it("has no bottom bar and no extended FAB any more (bars spec § Web)", () => {
    expect(html).not.toContain(">Dépense<");
    expect(html).not.toContain("h-navigation-bar grid-cols-4");
  });

  it("puts Add beside the dock on every tab once it has somewhere to go, not on /add's own page", () => {
    const shell = () =>
      renderToStaticMarkup(
        <NavigationShell addHref="/add">
          <p>Contenu</p>
        </NavigationShell>,
      );
    const adds = (h: string) =>
      h.split('aria-label="Ajouter une dépense"').length - 1;
    for (const pathname of ["/", "/activity", "/plan", "/accounts"]) {
      route.pathname = pathname;
      expect(adds(shell()), pathname).toBe(3);
    }
    // Add's dialog over Plan: the page under it is still Plan (WR3).
    route.pathname = "/add";
    expect(adds(shell())).toBe(3);
    route.page = "/add";
    expect(adds(shell())).toBe(2);
    route.pathname = route.page = "/plan";
  });

  it("clears the dock by 24px at the bottom of the page, 52px more with the accessory", () => {
    const main = /<main[^>]*class="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(main).toContain(
      "pb-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(6)+var(--dock-lift))]",
    );
    expect(main).toContain(
      "has-[[data-back-to-now]]:pb-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(6)+--spacing(3)+var(--spacing-month-capsule)+var(--dock-lift))]",
    );
    expect(main).toContain("medium:pb-0");
  });

  it("puts the Add button first in the sidebar's navigation landmark (R19)", () => {
    const sidebar = html.slice(html.indexOf('id="barre-laterale"'));
    const nav = sidebar.slice(
      sidebar.indexOf('aria-label="Navigation principale"'),
    );
    const firstControl = /<(button|a)\b[^>]*>/.exec(nav)?.[0] ?? "";
    expect(firstControl).toContain('aria-label="Ajouter une dépense"');
    // the collapse button sits in the wordmark row, before the landmark
    expect(sidebar.indexOf("Masquer la barre latérale")).toBeLessThan(
      sidebar.indexOf('aria-label="Navigation principale"'),
    );
  });

  it("lights the rail's pill from anywhere on the item", () => {
    for (const layer of [
      "group-hover/nav:before:opacity-(--state-layer-hover)",
      "group-focus-visible/nav:before:opacity-(--state-layer-focus)",
      "group-active/nav:before:opacity-(--state-layer-pressed)",
    ])
      expect(html).toContain(layer);
  });
});

describe("NavigationShell, the Comptes badge (system-components § Badges)", () => {
  it("counts the virements à faire on the rail's icon and trailing in the sidebar's row", () => {
    const one = exampleWorld.pendingTransfers.find((p) => p.doneAt === null);
    if (!one) throw new Error("no pending transfer in the seed");
    showPendingBadge([one, { ...one, id: newId() }]);
    const html = renderToStaticMarkup(
      <NavigationShell>
        <p>Contenu</p>
      </NavigationShell>,
    );
    showPendingBadge([]);
    // The name is the visible label then the count, said after it (WCAG
    // 2.5.3); the dock's unselected icon tab names itself in aria-label.
    const named = (
      html.match(/<a [^>]*href="\/accounts"[^>]*>.*?<\/a>/g) ?? []
    ).filter(
      (a) =>
        a.includes('<span class="sr-only">, 2 virements à faire</span>') ||
        a.includes('aria-label="Comptes, 2 virements à faire"'),
    );
    // Sidebar, rail and dock.
    expect(named).toHaveLength(3);
    for (const a of named ?? []) expect(a).toContain(">2</span>");
    const [sidebar] = named ?? [];
    expect(sidebar).toMatch(/data-badge="" class="[^"]*ms-auto/);
  });
});

describe("TopAppBar", () => {
  it("draws the navigation icon in onSurface and starts the title at 56px after it", () => {
    const html = renderToStaticMarkup(
      <TopAppBar
        title="Lignes archivées"
        navigation={<button type="button">retour</button>}
      />,
    );
    // ps-2 (8) + the 40px button + me-1 (4) + gap-1 (4) = 56
    expect(html).toMatch(
      /<div class="shrink-0 me-1 \*:text-on-surface"><button/,
    );
  });

  it("keeps the page's colour and shows its fade once content is under it, a toggled state", () => {
    const html = renderToStaticMarkup(<TopAppBar title="Plan" />);
    expect(html).toMatch(/class="app-bar-scrolled sticky[^"]* bg-surface /);
    expect(html).toContain("data-app-bar-flag");
  });

  it("end-aligns its actions' tooltips, so none spills past the window's edge", () => {
    const html = renderToStaticMarkup(
      <TopAppBar title="Plan" actions={<button type="button">a</button>} />,
    );
    expect(html).toContain(TOOLTIPS_END.replaceAll("&", "&amp;"));
    expect(TOOLTIPS_END).toContain("[&_.pocket-tooltip]:end-0");
  });

  it("swipes no title any more: yellow is for the hero, the tab and the month (B5)", () => {
    const html = renderToStaticMarkup(<TopAppBar title="Abonnements" />);
    expect(html).not.toContain("swipe");
    expect(html).toContain(">Abonnements</h1>");
  });
});

describe("brand marks", () => {
  it("splits the glyph into the bar and the pocket", () => {
    const [bar, body] = glyphParts();
    expect(bar).toMatch(/^M.*Z$/);
    expect(body).toMatch(/^M.*Z$/);
    expect(`${bar}${body}`).toBe(POCKET_GLYPH.d);
  });

  it("draws the bar in Surligneur on a brand surface", () => {
    const html = renderToStaticMarkup(<PocketGlyph tone="onBrand" bar />);
    expect(html).toContain("fill-hero-swipe");
    expect(html).toContain("fill-on-brand");
  });

  it("colors the wordmark per surface", () => {
    expect(renderToStaticMarkup(<Wordmark tone="onBrand" />)).toContain(
      "fill-on-brand",
    );
    expect(renderToStaticMarkup(<Wordmark />)).toContain("fill-on-surface");
  });
});

describe("Pocket components", () => {
  it("draws the empty state as a pocket holding its icon", () => {
    const html = renderToStaticMarkup(
      <EmptyState icon="edit_note" title="Ton plan est vide" />,
    );
    expect(html).toContain("--tone:var(--color-brand)");
    expect(html).toContain(">edit_note<");
    const group = renderToStaticMarkup(
      <EmptyState icon="savings" tone="mimosa" title="La poche est vide" />,
    );
    expect(group).toContain("--tone:var(--color-group-mimosa-fill)");
  });

  it("fills group avatars with the group's fill", () => {
    const html = renderToStaticMarkup(
      <GroupAvatar color="menthe" icon="shopping_cart" />,
    );
    expect(html).toContain("bg-group-menthe-fill");
    expect(html).toContain("text-group-menthe-on-fill");
  });

  it("sets the plan summary on a white object", () => {
    const html = renderToStaticMarkup(
      <PlanSummaryFigures
        summary={{ income: 240000, expenses: 181765, margin: 58235 }}
        month={"2026-12" as MonthKey}
        current={"2026-12" as MonthKey}
      />,
    );
    expect(html).toContain("bg-object");
  });
});
