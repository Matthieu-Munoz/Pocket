import type { LocalState } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { AccountsFromAddress, AccountsFromStore } from "./accounts-store";

const at = vi.hoisted(() => ({ hash: null as string | null }));

vi.mock("@/ui/pocket/use-address", () => ({
  useAddress: () =>
    at.hash === null
      ? null
      : { params: new URLSearchParams(at.hash), anchor: "", q: "" },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/accounts",
  useSelectedLayoutSegments: () => ["accounts"],
  useRouter: () => ({ push() {}, replace() {} }),
}));
vi.mock("@/ui/plan/local-data", async (original) => ({
  ...(await original<typeof import("@/ui/plan/local-data")>()),
  useLoadedBundle: (read: (s: LocalState) => unknown) =>
    read(stateFromWorld(W)),
  useLocalToday: () => W.today,
}));
it("shows the live list and one projection on a savings detail", () => {
  const html = renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <AccountsFromStore selection={{ kind: "pot", id: X.pots.voyage }} />
      </SnackbarProvider>
    </WithLocalStore>,
  );
  expect(html).toContain('type="range"');
  expect(html.match(/data-pot-size="tile"/g)).toHaveLength(3);
  expect(html.match(/data-pot-size="detail"/g)).toHaveLength(1);
  expect(html.match(/obj-pot-later/g)).toHaveLength(1);
  expect(html).toContain("Chaque mois");
  expect(html).toContain("obj-pocket");
});

it("shows what its address names; an id that can't be one is no page", () => {
  const draw = (hash: string | null) => {
    at.hash = hash;
    return renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <AccountsFromAddress />
        </SnackbarProvider>
      </WithLocalStore>,
    );
  };
  expect(draw("pot=voyage")).toContain("Cette page n’existe pas.");
  expect(draw(null)).toContain("data-skeleton");
  expect(draw(`pot=${X.pots.voyage}`)).toContain('data-pot-size="detail"');
  expect(draw("")).not.toContain("Cette page n’existe pas.");
});
