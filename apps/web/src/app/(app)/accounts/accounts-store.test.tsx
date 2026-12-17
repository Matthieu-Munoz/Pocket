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
import { AccountsFromStore } from "./accounts-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accounts",
  useRouter: () => ({ push() {}, replace() {} }),
  useSearchParams: () => new URLSearchParams(),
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
