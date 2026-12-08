import type { MonthKey } from "@pocket/shared";
import { POCKET_GLYPH } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { PlanSummaryFigures } from "@/ui/plan/plan-summary";
import { EmptyState } from "@/ui/pocket/empty-state";
import { MonthSwitcher } from "@/ui/pocket/month-switcher";
import { NavigationShell } from "./navigation-shell";
import { TOOLTIPS_END } from "./tooltip";
import { TopAppBar } from "./top-app-bar";
import { glyphParts, PocketGlyph, Wordmark } from "./wordmark";

const route = vi.hoisted(() => ({ pathname: "/plan" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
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
    // Sidebar and rail: named Ajouter une dépense, the sidebar's showing Ajouter.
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

  it("offers the Android APK: sidebar, rail, and a page footer below 600px", () => {
    // Plain download links (not client routes); none in the bottom bar.
    const links = html.match(/<a [^>]*href="\/pocket\.apk"[^>]*>/g) ?? [];
    expect(links).toHaveLength(3);
    for (const link of links) expect(link).toContain('download=""');
    expect(html).toContain("App Android");
    expect(html.indexOf('href="/pocket.apk"')).toBeLessThan(
      html.indexOf('href="/settings"'),
    );
    expect(html).toMatch(
      /<p class="[^"]*medium:hidden[^"]*"><a[^>]*href="\/pocket\.apk"[^>]*>Télécharger l’app Android<\/a>/,
    );
  });

  it("floats the compact FAB on Home and Activity only, once Add has somewhere to go", () => {
    const fabs = (h: string) => h.split("size-fab").length - 1;
    const shell = () =>
      renderToStaticMarkup(
        <NavigationShell onAdd={() => {}}>
          <p>Contenu</p>
        </NavigationShell>,
      );
    expect(fabs(html)).toBe(1); // the rail's, disabled
    expect(fabs(shell())).toBe(1); // Plan: the rail's only
    for (const pathname of ["/", "/activity"]) {
      route.pathname = pathname;
      const withAdd = shell();
      expect(withAdd, pathname).toContain(">Dépense<");
    }
    route.pathname = "/plan";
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

  it("lights the rail and bottom bar pill from anywhere on the item", () => {
    for (const layer of [
      "group-hover/nav:before:opacity-(--state-layer-hover)",
      "group-focus-visible/nav:before:opacity-(--state-layer-focus)",
      "group-active/nav:before:opacity-(--state-layer-pressed)",
    ])
      expect(html).toContain(layer);
  });
});

describe("TopAppBar", () => {
  it("never swipes a lone letter: À venir is swiped whole", () => {
    const html = renderToStaticMarkup(<TopAppBar title="À venir" topLevel />);
    expect(html).toContain('<span class="title-swipe">À venir</span>');
  });

  it("draws the navigation icon in onSurface and starts the title at 56px after it", () => {
    const html = renderToStaticMarkup(
      <TopAppBar
        title="Lignes archivées"
        navigation={<button type="button">retour</button>}
      />,
    );
    // px-1 (4) + the 40px button + me-2 (8) + gap-1 (4) = 56
    expect(html).toMatch(
      /<div class="shrink-0 me-2 \*:text-on-surface"><button/,
    );
  });

  it("turns surfaceContainer once content is under it, as a toggled state (not scroll-linked)", () => {
    const html = renderToStaticMarkup(<TopAppBar title="Plan" topLevel />);
    expect(html).toMatch(/class="app-bar-scrolled sticky/);
    expect(html).toContain("data-app-bar-flag");
  });

  it("end-aligns its actions' tooltips, so none spills past the window's edge", () => {
    const html = renderToStaticMarkup(
      <TopAppBar title="Plan" actions={<button type="button">a</button>} />,
    );
    expect(html).toContain(TOOLTIPS_END.replaceAll("&", "&amp;"));
    expect(TOOLTIPS_END).toContain("[&_.pocket-tooltip]:end-0");
  });

  it("swipes the first word on top-level screens only", () => {
    const top = renderToStaticMarkup(<TopAppBar title="Plan" topLevel />);
    expect(top).toContain('<span class="title-swipe">Plan</span>');
    const inner = renderToStaticMarkup(<TopAppBar title="Lignes archivées" />);
    expect(inner).not.toContain("title-swipe");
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
    expect(html).toContain("bg-brand");
    expect(html).toContain(">edit_note<");
    const group = renderToStaticMarkup(
      <EmptyState icon="savings" tone="mimosa" title="La poche est vide" />,
    );
    expect(group).toContain("bg-group-mimosa-fill");
  });

  it("highlights the current month", () => {
    const at = {
      current: "2026-12" as MonthKey,
      min: "2026-07" as MonthKey,
      max: "2027-12" as MonthKey,
      onChange: () => {},
    };
    expect(
      renderToStaticMarkup(
        <MonthSwitcher {...at} month={"2026-12" as MonthKey} />,
      ),
    ).toContain("bg-highlight");
    expect(
      renderToStaticMarkup(
        <MonthSwitcher {...at} month={"2027-01" as MonthKey} />,
      ),
    ).not.toContain("bg-highlight");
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
