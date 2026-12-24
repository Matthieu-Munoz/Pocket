import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationShell } from "./navigation-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/activity",
  useSelectedLayoutSegments: () => ["activity"],
  useRouter: () => ({ push() {} }),
}));
const net = vi.hoisted(() => ({
  online: true,
  sync: null as null | { state: string; unsent: number },
}));
vi.mock("@/ui/pocket/use-online", () => ({ useOnline: () => net.online }));
vi.mock("@/local/react", () => ({
  useOptionalStoreSelect: <T,>(select: (s: unknown) => T): T =>
    select(net.sync ? { sync: net.sync } : null),
}));

beforeEach(() => {
  net.online = true;
  net.sync = null;
});

/** The sidebar's and the rail's bottom lists. */
function navs() {
  const html = renderToStaticMarkup(
    <NavigationShell addHref="/add">
      <p>Contenu</p>
    </NavigationShell>,
  );
  const [sidebar = "", rail = ""] = html
    .split('aria-label="Navigation principale"')
    .slice(1);
  return { sidebar, rail: rail.split("</nav>")[0] ?? "" };
}

describe("what waits opens from the sidebar and the rail (TD-54, SY-59)", () => {
  const button =
    /<button[^>]*aria-label="Synchronisation[^>]*aria-haspopup="dialog"/;

  it("a button once something waits or failed", () => {
    for (const sync of [
      { state: "failed", unsent: 3 },
      { state: "failed", unsent: 0 },
      { state: "offline", unsent: 2 },
    ]) {
      net.sync = sync;
      const { sidebar, rail } = navs();
      expect(sidebar).toMatch(button);
      expect(rail).toMatch(button);
    }
  });

  it("the status alone with nothing to open", () => {
    net.sync = { state: "offline", unsent: 0 };
    const { sidebar, rail } = navs();
    expect(sidebar).toContain('aria-label="Synchronisation, hors ligne"');
    expect(sidebar).not.toMatch(button);
    expect(rail).not.toMatch(button);
  });
});

describe("NavigationShell's sync status: the range line's states (patterns D14)", () => {
  it("says nothing online with everything sent", () => {
    net.sync = { state: "idle", unsent: 0 };
    const { sidebar, rail } = navs();
    expect(sidebar).not.toContain("Synchronisation");
    expect(rail).not.toContain("Synchronisation");
  });

  it("failed: sync_problem in error, in the sidebar and on the rail", () => {
    net.sync = { state: "failed", unsent: 3 };
    const name = "Synchronisation, 3 modifications n’ont pas pu être envoyées.";
    const { sidebar, rail } = navs();
    expect(sidebar).toContain(`aria-label="${name}"`);
    expect(sidebar).toMatch(/text-error[^>]*>sync_problem</);
    expect(rail).toContain(`aria-label="${name}"`);
    expect(rail).toMatch(/data-tooltip[^>]*>Synchronisation, 3 modifications/);
    expect(rail).toMatch(/text-error[^>]*>sync_problem</);
  });

  it("the relay offline with a queue: cloud_off, the queue in its name", () => {
    net.sync = { state: "offline", unsent: 2 };
    const { sidebar } = navs();
    expect(sidebar).toContain(
      'aria-label="Synchronisation, hors ligne, 2 modifications pas encore envoyées"',
    );
    expect(sidebar).toContain(">cloud_off<");
  });

  it("a sync that has only just started shows nothing yet (300 ms)", () => {
    net.sync = { state: "syncing", unsent: 1 };
    const { sidebar } = navs();
    expect(sidebar).not.toContain("Synchronisation");
  });
});
