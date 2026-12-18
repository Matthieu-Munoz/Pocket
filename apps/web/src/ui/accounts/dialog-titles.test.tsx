// The account dialog's titles from the shared ACCOUNTS_COPY (AM15, web
// side): _Nouveau prêt_, _Modifier le compte_, _Modifier le prêt_.
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { AccountDialog, type AccountSheet } from "./dialogs";
import { seedAccountsData } from "./seed-data.testing";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {} }),
  usePathname: () => "/accounts",
}));

const seed = seedAccountsData();
const title = (sheet: AccountSheet) =>
  renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <AccountDialog sheet={sheet} data={seed} onClose={() => {}} />
      </SnackbarProvider>
    </WithLocalStore>,
  );
const edit = (id: string): AccountSheet => {
  const account = seed.accounts.find((a) => a.id === id);
  if (!account) throw new Error("no account");
  return { mode: "edit", account };
};

describe("AccountDialog titles (AM15)", () => {
  it("a new loan: Nouveau prêt", () => {
    expect(title({ mode: "new", loan: true })).toContain(">Nouveau prêt<");
  });
  it("editing an account: Modifier le compte", () => {
    expect(title(edit(X.accounts.compteCourant))).toContain(
      ">Modifier le compte<",
    );
  });
  it("editing a loan: Modifier le prêt", () => {
    const loan = seed.accounts.find((a) => a.kind === "loan");
    expect(title(edit(loan?.id ?? ""))).toContain(">Modifier le prêt<");
  });
});
