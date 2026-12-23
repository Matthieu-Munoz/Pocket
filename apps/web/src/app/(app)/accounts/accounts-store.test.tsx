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
import { AccountsFromStore, AccountsFromUrl } from "./accounts-store";

const url = vi.hoisted(() => ({ id: undefined as string | undefined }));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: url.id }),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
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

it("only an id that is there and malformed is a 404", () => {
  const draw = (id: string | undefined) => {
    url.id = id;
    return renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <AccountsFromUrl kind="pot" />
        </SnackbarProvider>
      </WithLocalStore>,
    );
  };
  expect(() => draw("voyage")).toThrow("NOT_FOUND");
  expect(() => draw(undefined)).not.toThrow();
  expect(draw(X.pots.voyage)).toContain('data-pot-size="detail"');
});
