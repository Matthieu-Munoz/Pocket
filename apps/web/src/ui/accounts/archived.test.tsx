import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import type { AccountsData } from "./accounts-view";
import { archivedList } from "./archived";
import { ArchivedDialog } from "./dialogs";
import { seedAccountsData } from "./seed-data.testing";

vi.mock("@/ui/pocket/use-online", async (original) => ({
  ...(await original<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => true,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/accounts",
}));

const AT = "2026-12-09T10:00:00.000Z";
const seed = seedAccountsData();

/** The seed with Voyage archived, and with Espèces archived too. */
function world({ especes = false } = {}): AccountsData {
  return {
    ...seed,
    accounts: seed.accounts.map((a) =>
      especes && a.id === X.accounts.especes ? { ...a, archivedAt: AT } : a,
    ),
    pots: seed.pots.map((p) =>
      p.id === X.pots.voyage ? { ...p, archivedAt: AT } : p,
    ),
  };
}

describe("archivedList (_Comptes archivés_ with archived pots)", () => {
  it("is empty when nothing is archived", () => {
    expect(archivedList(seed)).toEqual([]);
  });

  it("lists an archived pot under its active account, which keeps no action", () => {
    const list = archivedList(world());
    expect(list).toHaveLength(1);
    const [livret] = list;
    expect(livret?.account.id).toBe(X.accounts.livretA);
    expect(livret?.archived).toBe(false);
    expect(livret?.pots.map((p) => p.id)).toEqual([X.pots.voyage]);
  });

  it("lists archived accounts in list order, with their own archived pots", () => {
    const list = archivedList(world({ especes: true }));
    expect(list.map((e) => [e.account.id, e.archived])).toEqual([
      [X.accounts.livretA, false],
      [X.accounts.especes, true],
    ]);
    expect(list[1]?.pots).toEqual([]);
  });
});

describe("ArchivedDialog", () => {
  const html = renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <ArchivedDialog
          open
          data={world({ especes: true })}
          onClose={() => {}}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );

  it("names each archived thing with its own _Désarchiver_", () => {
    expect(html).toContain('aria-label="Désarchiver Espèces"');
    expect(html).toContain('aria-label="Désarchiver Voyage"');
    // The active account heads its pots, with nothing to unarchive.
    expect(html).not.toContain('aria-label="Désarchiver Livret A"');
    expect(html).toContain("Livret A");
  });

  it("gives a pot the meta _Archivée_ and an account _Archivé_", () => {
    expect(html).toMatch(/>Voyage<\/span><span[^>]*>Archivée</);
    expect(html).toMatch(/>Espèces<\/span><span[^>]*>Archivé</);
  });

  it("offers no _Désarchiver_ for a pot while its account is archived", () => {
    const both: AccountsData = {
      ...seed,
      accounts: seed.accounts.map((a) =>
        a.id === X.accounts.livretA ? { ...a, archivedAt: AT } : a,
      ),
      pots: seed.pots.map((p) =>
        p.id === X.pots.voyage ? { ...p, archivedAt: AT } : p,
      ),
    };
    const out = renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <ArchivedDialog open data={both} onClose={() => {}} />
        </SnackbarProvider>
      </WithLocalStore>,
    );
    expect(out).toContain('aria-label="Désarchiver Livret A"');
    expect(out).not.toContain('aria-label="Désarchiver Voyage"');
    expect(out).toContain(">Voyage<");
  });
});
