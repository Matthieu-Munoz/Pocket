import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { readComptes } from "@/app/(app)/accounts/comptes-request";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import type { Selection } from "./accounts-view";
import { ComptesScreen } from "./comptes-screen";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accounts",
  useRouter: () => ({ push() {}, replace() {} }),
}));
const online = vi.hoisted(() => ({ value: true }));
vi.mock("@/ui/pocket/use-online", async (original) => ({
  ...(await original<typeof import("@/ui/pocket/use-online")>()),
  useOnline: () => online.value,
}));
function render(selection: Selection = null) {
  const read = readComptes(stateFromWorld(W), W.today, selection);
  return renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <ComptesScreen
          request={read}
          renderPocket={({ view }) => <span>{view.everyday.lead?.name}</span>}
          drawPot={(pot) => <div data-pot={pot.id} />}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );
}
it("keeps a default wide detail and orders the pocket, savings, loans and detail", () => {
  const html = render();
  const labels = [
    "Soldes au 10 déc.",
    "Un compte",
    "Une poche",
    "Un prêt",
    'id="virements"',
    "Épargne",
    "Prêts",
    "Corriger le solde",
    "Passé",
  ];
  let last = -1;
  for (const label of labels) {
    const at = html.indexOf(label, last + 1);
    expect(at, label).toBeGreaterThan(last);
    last = at;
  }
  expect(html).not.toContain('data-detail="true"');
  expect(html).not.toContain("Virements à faire");
  expect(html).not.toContain("Comptes archivés");
});
it("links an old loan address to an expanded bar without replacing the lead detail", () => {
  const html = render({ kind: "loan", id: X.accounts.pretAuto });
  expect(html).toMatch(
    /aria-expanded="true"[^>]*><span class="sr-only">Prêt auto, reste 3240 euros/,
  );
  expect(html).toContain("obj-bar");
  expect(html).toContain('data-bar-level=""');
  expect(html).toContain("mars 2028");
  expect(html).toContain('class="obj-panel" data-open="true"');
  expect(html).toContain(`/ahead#loan-${X.accounts.pretAuto}`);
  expect(html).toMatch(
    /aria-expanded="false"[^>]*><span class="sr-only">Prêt étudiant/,
  );
  expect(html).toContain("Corriger le solde");
  expect(html).not.toContain('data-detail="true"');
});
it("opens a pot as the compact page while keeping the matching tile current when wide", () => {
  const html = render({ kind: "pot", id: X.pots.voyage });
  expect(html).toContain('data-detail="true"');
  expect(html).toContain('aria-current="page"');
  expect(html).toContain("Chaque mois");
  expect(html).not.toContain("Corriger le solde");
});
it("keeps the dated offline subtitle", () => {
  online.value = false;
  try {
    expect(render().replace(/<[^>]*>/g, "")).toContain(
      "Soldes au 10 déc. · hors ligne",
    );
  } finally {
    online.value = true;
  }
});
