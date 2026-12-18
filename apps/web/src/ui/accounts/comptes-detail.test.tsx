import { type ComptesSelection, comptesPage } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { ComptesDetail } from "./comptes-detail";
import styles from "./comptes-detail.module.css";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accounts",
  useRouter: () => ({ push() {} }),
}));
function render(choice: ComptesSelection) {
  const page = comptesPage(stateFromWorld(W), W.today, choice);
  return renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <ComptesDetail
          page={page}
          headingId="chosen"
          onBack={() => {}}
          onEdit={() => {}}
          onArchive={() => {}}
          onSheet={() => {}}
          onCreateLine={() => {}}
          drawPot={(pot) => (
            <span data-fill={pot.level} data-later={pot.laterLevel} />
          )}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );
}
it("keeps the forecast passive and turns each past operation into an all-period link", () => {
  const html = render({ kind: "account", id: X.accounts.compteCourant });
  expect(html).toContain("Corriger le solde");
  expect(html).not.toContain("Visible à l’accueil");
  expect(html).toContain("D’ici au 4 janvier");
  expect(html).toContain("Dépenses du plan");
  expect(html).toContain("Passé");
  expect(html).toContain(
    `period=all&amp;account=${X.accounts.compteCourant}&amp;tx=`,
  );
  expect(
    html.slice(html.indexOf("D’ici au"), html.indexOf("Passé")),
  ).not.toContain("href=");
  expect(html).not.toContain("Historique");
});
it("makes the saving account’s visible state an accessible menu choice and links each pot", () => {
  const html = render({ kind: "account", id: X.accounts.livretA });
  expect(html).toContain('role="menuitemcheckbox"');
  expect(html).toContain('aria-checked="false"');
  expect(html).toContain("Visible à l’accueil");
  expect(html).toContain("Sans poche");
  expect(html).toContain(`/accounts/pots/${X.pots.voyage}`);
});
it("keeps the real fill, the projection, the amount due and the live stepper separate", () => {
  const html = render({ kind: "pot", id: X.pots.voyage });
  expect(html).toContain('data-fill="0.6" data-later="0.94"');
  expect(html).toContain("dont 180");
  expect(html).toContain("Chaque mois");
  expect(html).toContain(`/ahead#pot-${X.pots.voyage}`);
  expect(html).toContain("/plan?line=");
  expect(html).toContain('Viser 3<span class="money-sep"');
  expect(html).toContain('sur 3<span class="money-sep"');
  expect(html).toContain("Payer avec cette poche");
  expect(html).toContain('<span class="sr-only">Viser 3000 euros</span>');
  expect(html).not.toContain("Garder ");
  expect(html).toContain(`period=all&amp;pot=${X.pots.voyage}`);
});
it("gives _Les mois à venir_ its icon like every other menu item (WM11)", () => {
  const html = render({ kind: "pot", id: X.pots.voyage });
  expect(html).toMatch(/calendar_view_month<\/span>Les mois à venir/);
});
it("draws the planned amounts _D’ici au_ in pencil, the history in ink (FY-02)", () => {
  const html = render({ kind: "account", id: X.accounts.compteCourant });
  const ahead = html.slice(html.indexOf("D’ici au"), html.indexOf("Passé"));
  const past = html.slice(html.indexOf("Passé"));
  expect(ahead).toContain(`num-pencil ${styles.planned}`);
  expect(past).not.toContain(styles.planned);
});
it("bolds the pot's figure in its sentence (FY-03)", () => {
  const html = render({ kind: "pot", id: X.pots.voyage });
  expect(html).toMatch(
    /<b class="font-semibold text-ink">2<span class="money-sep"[^>]*>[^<]*<\/span>820/,
  );
});
