// _Début du mois_ on the account's form (accounts.md § Account form; owner
// round 3, Task U1): a select and its live sentence, not on a loan; saved by
// `account.monthStart` only when the choice changed, after the account's own
// patch or its creation; a failure keeps the form open with the choice kept.
// The store is the app's own on the example world; the controls are recorders.
import { ApiError, type Id, type IsoDate } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ids } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  /** The last props of each control, by its label. */
  byLabel: {} as Record<string, Props>,
  error: null as string | null,
  left: 0,
}));
const record = (p: Props) => {
  seen.byLabel[p.label as string] = p;
  return null;
};

vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  const none = { addEventListener: () => ({ remove() {} }) };
  return { ...reactNative, AppState: none };
});
vi.mock("expo-router", () => ({
  router: {
    canGoBack: () => true,
    back: () => {
      seen.left += 1;
    },
  },
  usePreventRemove: () => () => {},
}));
vi.mock("../add/sheets", () => ({ DiscardDialog: () => null }));
vi.mock("../plan/FormError", () => ({
  FormError: ({ message }: { message: string | null }) => {
    seen.error = message;
    return null;
  },
}));
vi.mock("../plan/IconGrid", () => ({ IconGrid: () => null }));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: () => "Pocket n’a pas pu enregistrer",
}));
vi.mock("../system/BottomBar", () => ({
  BottomBar: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Screen", () => ({
  Screen: ({ children }: { children?: ReactNode }) => children ?? null,
  ScreenScrollView: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/AmountField", () => ({ AmountField: record }));
vi.mock("../system/Button", () => ({ Button: record }));
vi.mock("../system/SelectField", () => ({ SelectField: record }));
vi.mock("../system/Switch", () => ({ Switch: record }));
vi.mock("../system/TextField", () => ({ TextField: record }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AccountFormScreen } = await import("./AccountForms");
const { localApi } = await import("../plan/pocket-store");

const CARD = ids.accounts.carteTitresRestaurant;
const START = "Début du mois";
const call = (label: string, prop: string, ...args: unknown[]) =>
  live(() => {
    const props = seen.byLabel[label];
    if (!props) throw new Error(`no ${label}`);
    return (props[prop] as (...a: unknown[]) => unknown)(...args);
  });
const pick = (value: string) => call(START, "onChange", value);
/** Presses _Enregistrer_ and waits for the form to leave, or to say why not. */
const save = async () => {
  const left = seen.left;
  await call("Enregistrer", "onPress");
  await vi.waitFor(async () => {
    await live(() => new Promise((done) => setTimeout(done, 10)));
    expect(seen.left > left || seen.error !== null).toBe(true);
  });
};
const account = (id: Id) =>
  seen.world?.store.state.all("account").find((a) => a.id === id);

beforeEach(async () => {
  seen.world = await worldStore("2026-12-10" as IsoDate);
  seen.byLabel = {};
  seen.error = null;
  seen.left = 0;
  vi.restoreAllMocks();
});

describe("Début du mois on the account form", () => {
  it("the choices, and the sentence follows the pick", async () => {
    const form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    const field = () => seen.byLabel[START] as Props;
    const labels = (field().options as { label: string }[]).map((o) => o.label);
    expect(labels.slice(0, 3)).toEqual([
      "Comme le budget",
      "Le 1er du mois",
      "Le 2",
    ]);
    expect(labels).toHaveLength(32);
    expect(field().value).toBe("budget");
    expect(field().supportingText).toBe(
      "Décembre va du 5 décembre au 4 janvier.",
    );
    await pick("2");
    expect(field().value).toBe("2");
    expect(field().supportingText).toMatch(
      /^Décembre ira du \d+ décembre au 1er janvier\.$/,
    );
    await form.unmount();
  });

  it("not on a loan", async () => {
    const edit = await mount(
      <AccountFormScreen mode="edit" id={ids.accounts.pretEtudiant} />,
    );
    expect(seen.byLabel[START]).toBeUndefined();
    await edit.unmount();
    const made = await mount(<AccountFormScreen mode="new" kind="loan" />);
    expect(seen.byLabel[START]).toBeUndefined();
    await made.unmount();
  });

  it("saves after the account's patch, only when the choice changed", async () => {
    const patch = vi.spyOn(localApi, "accountsPatch");
    const month = vi.spyOn(localApi, "accountsMonthStart");
    let form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    await pick("2");
    await pick("budget");
    await save();
    expect(patch).toHaveBeenCalledTimes(1);
    expect(month).not.toHaveBeenCalled();
    await form.unmount();

    form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    await pick("2");
    await save();
    expect(month).toHaveBeenCalledWith({
      params: { id: CARD },
      body: { startDay: 2 },
    });
    expect(patch.mock.invocationCallOrder.at(-1)).toBeLessThan(
      month.mock.invocationCallOrder[0] ?? 0,
    );
    expect(account(CARD)?.monthStart).toMatchObject([{ startDay: 2 }]);
    expect(seen.left).toBe(2);
    await form.unmount();
  });

  it("a new account: created, then its day; a failure keeps the form and the choice", async () => {
    const create = vi.spyOn(localApi, "accountsCreate");
    const month = vi
      .spyOn(localApi, "accountsMonthStart")
      .mockRejectedValueOnce(new ApiError(0, "network", "down"));
    const form = await mount(
      <AccountFormScreen mode="new" kind="mealVoucher" />,
    );
    await call("Solde aujourd’hui", "onChange", 4000, null);
    await pick("2");
    await save();
    expect(create).toHaveBeenCalledTimes(1);
    const id = create.mock.calls[0]?.[0].body.id as Id;
    expect(seen.error).toBe("Pocket n’a pas pu enregistrer");
    expect(seen.left).toBe(0);
    expect(seen.byLabel[START]?.value).toBe("2");
    expect(account(id)?.monthStart).toEqual([]);

    await save();
    expect(create).toHaveBeenCalledTimes(1);
    expect(month).toHaveBeenCalledTimes(2);
    expect(account(id)?.monthStart).toMatchObject([{ startDay: 2 }]);
    expect(seen.left).toBe(1);
    await form.unmount();
  });
});
