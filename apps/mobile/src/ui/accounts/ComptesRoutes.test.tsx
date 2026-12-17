import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import AccountsTab from "@/app/(tabs)/accounts";
import AccountRoute from "@/app/accounts/[id]";
import LoanRoute from "@/app/loans/[id]";
import PotRoute from "@/app/pots/[id]";
import { ids } from "@/data/test-fixtures";
import { render } from "@/test/native-host";

const host = vi.hoisted(() => ({
  id: "",
  pocket: vi.fn(),
  art: vi.fn(),
  skeleton: vi.fn(),
  detail: vi.fn(),
  redirect: vi.fn(),
  pot: {
    tile: { level: 1 },
    reached: false,
    laterLevel: null as number | null,
  },
}));
type RenderPot = (pot: typeof host.pot) => ReactNode;

vi.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: host.id }),
  Redirect: ({ href }: { href: unknown }) => {
    host.redirect(href);
    return null;
  },
}));
vi.mock("./ComptesList", () => ({
  ComptesList: ({
    loading,
    renderPocket,
    renderPot,
  }: {
    loading: ReactNode;
    renderPocket: (props: { readerRef: string }) => ReactNode;
    renderPot: RenderPot;
  }) => (
    <>
      {loading}
      {renderPocket({ readerRef: "reader" })}
      {renderPot(host.pot)}
    </>
  ),
}));
vi.mock("./ComptesPocket", () => ({ ComptesPocket: host.pocket }));
vi.mock("./ComptesSkeleton", () => ({ ComptesSkeleton: host.skeleton }));
vi.mock("../objects/FilledPocket", () => ({ FilledPocketArt: host.art }));
vi.mock("./ComptesDetail", () => ({
  ComptesDetail: ({
    id,
    kind,
    renderPot,
  }: {
    id: string;
    kind: string;
    renderPot?: RenderPot;
  }) => {
    host.detail({ id, kind });
    return renderPot?.(host.pot) ?? null;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  host.pot = { tile: { level: 1 }, reached: false, laterLevel: null };
});

it("mounts the list with the loading state and the connected pocket, keeping no-goal pots lidless", () => {
  render(<AccountsTab />);
  expect(host.skeleton).toHaveBeenCalledOnce();
  expect(host.pocket.mock.calls[0]?.[0]).toMatchObject({ readerRef: "reader" });
  expect(host.art.mock.calls[0]?.[0]).toMatchObject({
    variant: "list",
    view: host.pot.tile,
    lid: false,
  });
  host.pot.reached = true;
  render(<AccountsTab />);
  expect(host.art.mock.calls[1]?.[0].lid).toBe(true);
});

it("renders only the real fill on the list and enables projection on the pot page", () => {
  host.id = ids.pots.voyage;
  host.pot.tile.level = 0.6;
  host.pot.laterLevel = 0.94;
  render(<AccountsTab />);
  expect(host.art.mock.calls[0]?.[0]).not.toHaveProperty("laterLevel");
  render(<PotRoute />);
  expect(host.detail).toHaveBeenCalledWith({ kind: "pot", id: host.id });
  expect(host.art.mock.calls[1]?.[0]).toMatchObject({
    variant: "detail",
    view: host.pot.tile,
    laterLevel: 0.94,
    lid: false,
  });
  host.pot.reached = true;
  render(<PotRoute />);
  expect(host.art.mock.calls[2]?.[0].lid).toBe(true);
});

it("keeps account details native and sends an old loan link to its inline position", () => {
  host.id = ids.accounts.compteCourant;
  render(<AccountRoute />);
  expect(host.detail).toHaveBeenCalledWith({ kind: "account", id: host.id });
  host.id = ids.accounts.pretAuto;
  render(<LoanRoute />);
  expect(host.redirect).toHaveBeenCalledWith({
    pathname: "/accounts",
    params: { loan: host.id },
  });
});
