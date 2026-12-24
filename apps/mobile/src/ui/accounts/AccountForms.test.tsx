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
  haptics: [] as string[],
  show: vi.fn(),
  title: "",
  back: () => {},
  retry: () => {},
  discard: null as null | { onDiscard: () => void; onKeep: () => void },
  prevent: null as null | ((event: { repeat: () => void }) => void),
}));
const record = (p: Props) => {
  seen.byLabel[p.label as string] = p;
  return null;
};

vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => true,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => seen.haptics.push(kind),
}));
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
  usePreventRemove: (enabled: boolean, handler: typeof seen.prevent) => {
    seen.prevent = enabled ? handler : null;
    return () => {
      seen.prevent = null;
    };
  },
}));
vi.mock("../system/ConfirmDialog", () => ({
  DiscardDialog: (props: typeof seen.discard) => {
    seen.discard = props;
    return null;
  },
}));
vi.mock("../system/FormError", () => ({
  FormError: ({
    message,
    onRetry,
  }: {
    message: string | null;
    onRetry: () => void;
  }) => {
    seen.retry = onRetry;
    seen.error = message;
    return null;
  },
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: seen.show }),
}));
vi.mock("../plan/IconGrid", () => ({ IconGrid: () => null }));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: () => "Pocket n’a pas pu enregistrer",
}));
vi.mock("../system/BottomBar", () => ({
  BottomBar: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Screen", () => ({
  Screen: ({
    children,
    title,
    onBack,
  }: {
    children?: ReactNode;
    title: string;
    onBack: () => void;
  }) => {
    seen.title = title;
    seen.back = onBack;
    return children ?? null;
  },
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

const { AccountFormScreen, PotFormScreen } = await import("./AccountForms");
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

let generation = 0;
beforeEach(async () => {
  seen.world = await worldStore("2026-12-10" as IsoDate);
  seen.byLabel = {};
  seen.error = null;
  seen.left = 0;
  seen.haptics.length = 0;
  seen.title = "";
  seen.discard = null;
  seen.prevent = null;
  vi.restoreAllMocks();
  seen.show.mockClear();
  // cachedLocalData is shared across mounts. Each fixture starts a new
  // controller with the same initial version, unlike the app's one store.
  const controller = seen.world.controller;
  const version = controller.getStateVersion.bind(controller);
  const base = ++generation * 100;
  vi.spyOn(controller, "getStateVersion").mockImplementation(
    () => base + version(),
  );
});

describe("Compte par défaut on the account form (AM19)", () => {
  it("says why it can't be turned off on the default account, and only there", async () => {
    const DEFAULT = "Compte par défaut";
    let form = await mount(
      <AccountFormScreen mode="edit" id={ids.accounts.compteCourant} />,
    );
    expect(seen.byLabel[DEFAULT]).toMatchObject({
      checked: true,
      disabled: true,
      supportingText:
        "C’est ton compte par défaut. Choisis-en un autre pour le changer.",
    });
    await form.unmount();
    form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    expect(seen.byLabel[DEFAULT]?.supportingText).toBeUndefined();
    await form.unmount();
  });

  it("sits flush, its label on the fields' labels' edge (AP-08)", async () => {
    const form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    expect(seen.byLabel["Compte par défaut"]).toMatchObject({ flush: true });
    await form.unmount();
  });
});

describe("Début du mois on the account form", () => {
  it("the choices, and the sentence follows the pick", async () => {
    const form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    expect(seen.title).toBe("Modifier le compte");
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
    // One title pattern for every form (AM15).
    expect(seen.title).toBe("Modifier le prêt");
    await edit.unmount();
    const made = await mount(<AccountFormScreen mode="new" kind="loan" />);
    expect(seen.byLabel[START]).toBeUndefined();
    expect(seen.title).toBe("Nouveau prêt");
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

describe("creating a pot with no active savings", () => {
  async function firstPot() {
    await localApi.accountsArchive({ params: { id: ids.accounts.livretA } });
    return mount(<PotFormScreen mode="new" accountId={null} />);
  }
  async function waitForTitle(title: string) {
    await vi.waitFor(async () => {
      await live(() => new Promise((done) => setTimeout(done, 10)));
      expect(seen.title).toBe(title);
    });
  }
  function tapSave() {
    const submit = seen.byLabel.Enregistrer?.onPress;
    if (typeof submit !== "function") throw Error("No save");
    submit();
  }
  it("only enters the pot after the account month retry and writes each requested object once", async () => {
    const create = vi.spyOn(localApi, "accountsCreate");
    const patch = vi.spyOn(localApi, "accountsPatch");
    const pot = vi.spyOn(localApi, "potsCreate");
    const month = vi
      .spyOn(localApi, "accountsMonthStart")
      .mockRejectedValueOnce(new ApiError(0, "network", "down"));
    const form = await firstPot();
    try {
      expect(seen.title).toBe("Nouveau compte épargne");
      expect(create).not.toHaveBeenCalled();
      await call("Nom", "onChangeText", "Livret voyage");
      await call("Solde aujourd’hui", "onChange", 20000, null);
      await pick("2");
      await live(() => {
        tapSave();
        tapSave();
      });
      await vi.waitFor(async () => {
        await live(() => new Promise((done) => setTimeout(done, 10)));
        expect(seen.error).toBe("Pocket n’a pas pu enregistrer");
      });
      expect(create).toHaveBeenCalledOnce();
      const id = create.mock.calls[0]?.[0].body.id as Id;
      expect(account(id)).toMatchObject({
        name: "Livret voyage",
        kind: "savings",
        startingBalance: 20000,
      });
      expect(seen.title).toBe("Nouveau compte épargne");
      expect(seen.byLabel[START]?.value).toBe("2");
      expect(seen.left).toBe(0);
      expect(pot).not.toHaveBeenCalled();
      await live(() => {
        seen.retry();
        tapSave();
      });
      await waitForTitle("Nouvelle poche");
      expect(create).toHaveBeenCalledOnce();
      expect(patch).not.toHaveBeenCalled();
      expect(month).toHaveBeenCalledTimes(2);
      expect(account(id)?.monthStart).toMatchObject([{ startDay: 2 }]);
      expect(seen.left).toBe(0);
      expect(seen.byLabel.Nom?.value).toBe("");
      expect(pot).not.toHaveBeenCalled();
      await call("Nom", "onChangeText", "Mer");
      await call("Solde aujourd’hui", "onChange", 1000, null);
      await live(() => {
        tapSave();
        tapSave();
      });
      await vi.waitFor(async () => {
        await live(() => new Promise((done) => setTimeout(done, 10)));
        expect(seen.left).toBe(1);
      });
      expect(pot).toHaveBeenCalledOnce();
      expect(pot.mock.calls[0]?.[0].body).toMatchObject({
        accountId: id,
        name: "Mer",
        startingBalance: 1000,
      });
    } finally {
      await form.unmount();
    }
  });
  it("discards changes to the first step without creating anything", async () => {
    const create = vi.spyOn(localApi, "accountsCreate");
    const pot = vi.spyOn(localApi, "potsCreate");
    const form = await firstPot();
    try {
      expect(seen.title).toBe("Nouveau compte épargne");
      await call("Nom", "onChangeText", "Projet");
      await live(() => seen.back());
      expect(seen.left).toBe(0);
      await live(() => seen.discard?.onKeep());
      const repeat = vi.fn();
      await live(() => seen.prevent?.({ repeat }));
      await live(() => seen.discard?.onDiscard());
      expect(repeat).toHaveBeenCalledOnce();
      expect(create).not.toHaveBeenCalled();
      expect(pot).not.toHaveBeenCalled();
    } finally {
      await form.unmount();
    }
  });
  it("does not leave during an unresolved save, then cancels just the pot", async () => {
    const waiting = Promise.withResolvers<void>();
    const realCreate = localApi.accountsCreate;
    const create = vi
      .spyOn(localApi, "accountsCreate")
      .mockImplementation(async (args) => {
        await waiting.promise;
        return realCreate(args);
      });
    const pot = vi.spyOn(localApi, "potsCreate");
    const form = await firstPot();
    try {
      expect(seen.title).toBe("Nouveau compte épargne");
      await call("Solde aujourd’hui", "onChange", 0, null);
      await live(() => {
        tapSave();
        tapSave();
      });
      expect(create).toHaveBeenCalledOnce();
      const repeat = vi.fn();
      expect(seen.prevent).not.toBeNull();
      await live(() => {
        seen.back();
        seen.prevent?.({ repeat });
      });
      expect(seen.discard).toBeNull();
      expect(seen.left).toBe(0);
      expect(repeat).not.toHaveBeenCalled();
      waiting.resolve();
      await waitForTitle("Nouvelle poche");
      await live(() => seen.back());
      expect(seen.left).toBe(1);
      expect(pot).not.toHaveBeenCalled();
      expect(create).toHaveBeenCalledOnce();
    } finally {
      waiting.resolve();
      await form.unmount();
    }
  });
  it("keeps the first savings form through a sync and uses its newly created account", async () => {
    const form = await firstPot();
    try {
      await call("Nom", "onChangeText", "Projet");
      await live(async () => {
        await localApi.accountsUnarchive({
          params: { id: ids.accounts.livretA },
        });
      });
      expect(seen.title).toBe("Nouveau compte épargne");
      expect(seen.byLabel.Nom?.value).toBe("Projet");
      await call("Solde aujourd’hui", "onChange", 0, null);
      await live(tapSave);
      await waitForTitle("Nouvelle poche");
      const made = seen.world?.store.state
        .all("account")
        .find((row) => row.name === "Projet");
      expect(made?.kind).toBe("savings");
      expect(seen.byLabel["Dans le compte"]?.value).toBe(made?.id);
    } finally {
      await form.unmount();
    }
  });
  it("never creates a pot under a savings account archived while editing", async () => {
    const form = await mount(
      <PotFormScreen mode="new" accountId={ids.accounts.livretA} />,
    );
    const create = vi.spyOn(localApi, "potsCreate");
    try {
      await call("Nom", "onChangeText", "Projet");
      await call("Solde aujourd’hui", "onChange", 0, null);
      await live(async () => {
        await localApi.accountsArchive({
          params: { id: ids.accounts.livretA },
        });
      });
      await save();
      expect(create).not.toHaveBeenCalled();
      expect(seen.left).toBe(0);
      expect(seen.byLabel.Nom?.value).toBe("Projet");
      await live(async () => {
        await localApi.accountsUnarchive({
          params: { id: ids.accounts.livretA },
        });
      });
      await save();
      expect(create).toHaveBeenCalledOnce();
      expect(seen.left).toBe(1);
    } finally {
      await form.unmount();
    }
  });
  it("opens the usual pot form immediately when there is an active savings account", async () => {
    const create = vi.spyOn(localApi, "accountsCreate");
    const form = await mount(
      <PotFormScreen mode="new" accountId={ids.accounts.livretA} />,
    );
    expect(seen.title).toBe("Nouvelle poche");
    expect(seen.byLabel[START]).toBeUndefined();
    await live(() => seen.back());
    expect(seen.left).toBe(1);
    expect(create).not.toHaveBeenCalled();
    await form.unmount();
  });
});

describe("what the phone answers to _Enregistrer_ (AS40)", () => {
  it("a missing balance is refused, then the account is saved: one cue each", async () => {
    const root = await mount(<AccountFormScreen mode="new" kind="cash" />);
    await call("Enregistrer", "onPress");
    expect(seen.haptics).toEqual(["reject"]);
    await call("Solde aujourd’hui", "onChange", 1200, null);
    await save();
    expect(seen.haptics).toEqual(["reject", "confirm"]);
    await root.unmount();
  });
});

// Its fields came back on for ten frames before the page left (seen on the
// emulator, 23 December).
describe("a saved form leaves as it is", () => {
  it.each([
    [
      "account",
      <AccountFormScreen key="account" mode="new" kind="cash" />,
      "Solde aujourd’hui",
    ],
    [
      "pot",
      <PotFormScreen key="pot" mode="new" accountId={ids.accounts.livretA} />,
      "Solde aujourd’hui",
    ],
  ])("%s: every field still off once it has left", async (_, form, balance) => {
    const root = await mount(form);
    await call("Nom", "onChangeText", "Vélo");
    await call(balance, "onChange", 5000, null);
    await save();
    expect(seen.left).toBe(1);
    expect(seen.byLabel.Enregistrer?.loading).toBe(true);
    expect(seen.byLabel[balance]?.disabled).toBe(true);
    await root.unmount();
  });
});

describe("optional monetary fields", () => {
  const decimals = "Deux chiffres après la virgule au maximum";

  it("does not erase an existing goal or month on a malformed edit, but accepts explicit clearing", async () => {
    const patch = vi.spyOn(localApi, "potsPatch");
    const id = ids.pots.voyage;
    const form = await mount(<PotFormScreen mode="edit" id={id} />);
    expect(seen.title).toBe("Modifier la poche");
    try {
      await call("Objectif", "onChange", null, decimals);
      await call("Enregistrer", "onPress");
      expect(patch).not.toHaveBeenCalled();
      expect(seen.left).toBe(0);
      expect(seen.byLabel.Objectif?.errorText).toBe(decimals);
      expect(seen.world?.store.state.get("pot", id)?.targetAmount).toBe(300000);
      await call("Objectif", "onChange", null, null);
      await save();
      expect(patch).toHaveBeenCalledOnce();
      expect(patch.mock.calls[0]?.[0].body).toMatchObject({
        targetAmount: null,
        targetMonth: null,
      });
    } finally {
      await form.unmount();
    }
  });

  it("keeps a mistyped monthly payment dirty and does not silently omit the loan line", async () => {
    const create = vi.spyOn(localApi, "accountsCreate");
    const form = await mount(<AccountFormScreen mode="new" kind="loan" />);
    try {
      await call("Mensualité", "onChange", null, decimals);
      expect(seen.prevent).not.toBeNull();
      await call("Reste à payer", "onChange", 300000, null);
      await call("Enregistrer", "onPress");
      expect(create).not.toHaveBeenCalled();
      expect(seen.byLabel.Mensualité?.errorText).toBe(decimals);
      expect(seen.left).toBe(0);
      await call("Mensualité", "onChange", null, null);
      await save();
      expect(create).toHaveBeenCalledOnce();
    } finally {
      await form.unmount();
    }
  });
});

it("does not advance from a failed month write if the new savings account was archived", async () => {
  await localApi.accountsArchive({ params: { id: ids.accounts.livretA } });
  const month = vi
    .spyOn(localApi, "accountsMonthStart")
    .mockRejectedValueOnce(new ApiError(0, "network", "down"));
  const create = vi.spyOn(localApi, "accountsCreate");
  const form = await mount(<PotFormScreen mode="new" accountId={null} />);
  try {
    await call("Solde aujourd’hui", "onChange", 1000, null);
    await pick("2");
    await save();
    const id = create.mock.calls[0]?.[0].body.id as Id;
    await live(async () => {
      await localApi.accountsArchive({ params: { id } });
    });
    await call("Enregistrer", "onPress");
    await live(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(month).toHaveBeenCalledOnce();
    expect(account(id)?.monthStart).toEqual([]);
    expect(seen.title).toBe("Nouveau compte épargne");
    expect(seen.error).not.toBeNull();
  } finally {
    await form.unmount();
  }
});

describe("what a saved form says, and takes back", () => {
  const said = () => seen.show.mock.calls.at(-1)?.[0];
  const undo = () => live(() => said().action.onPress());
  const lines = () => seen.world?.store.state.all("line") ?? [];

  it("changes a type, refuses it with the reason, and gives both back (AC-73, AC-74)", async () => {
    let form = await mount(
      <AccountFormScreen mode="edit" id={ids.accounts.livretA} />,
    );
    await call("Type", "onChange", "current");
    expect(seen.byLabel.Type?.errorText).toBe(
      "Une poche doit être dans un compte épargne",
    );
    const patch = vi.spyOn(localApi, "accountsPatch");
    await call("Enregistrer", "onPress");
    expect(patch).not.toHaveBeenCalled();
    expect(seen.left).toBe(0);
    await form.unmount();

    form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    await call("Type", "onChange", "cash");
    await call("Nom", "onChangeText", "Tickets");
    await save();
    expect(account(CARD)).toMatchObject({ name: "Tickets", kind: "cash" });
    expect(said().message).toBe("Compte modifié");
    await form.unmount();
    await undo();
    expect(account(CARD)).toMatchObject({
      name: "Carte titres-restaurant",
      kind: "mealVoucher",
    });
  });

  it("says nothing when nothing changed, and offers no way back over a month start", async () => {
    let form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    await save();
    expect(seen.show).not.toHaveBeenCalled();
    await form.unmount();
    form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    await pick("2");
    await save();
    expect(said()).toMatchObject({ message: "Compte modifié" });
    expect(said().action).toBeUndefined();
    await form.unmount();
  });

  it("takes back an account made by mistake (AC-76)", async () => {
    const form = await mount(<AccountFormScreen mode="new" kind="cash" />);
    await call("Solde aujourd’hui", "onChange", 4000, null);
    await call("Compte par défaut", "onChange", true);
    const create = vi.spyOn(localApi, "accountsCreate");
    await save();
    const id = create.mock.calls[0]?.[0].body.id as Id;
    expect(said().message).toBe("Compte ajouté");
    await form.unmount();
    await undo();
    expect(account(id)).toBeUndefined();
    expect(seen.world?.store.state.all("settings")[0]?.defaultAccountId).toBe(
      ids.accounts.compteCourant,
    );
  });

  it("adds the payment a loan was made without, once (AC-31)", async () => {
    const loan = "01939a00-0000-7000-8000-0000000009a1" as Id;
    await localApi.accountsCreate({
      body: {
        id: loan,
        name: "Prêt travaux",
        kind: "loan",
        startingBalance: 100000,
        startingDate: "2026-12-10" as IsoDate,
      },
    });
    const form = await mount(<AccountFormScreen mode="edit" id={loan} />);
    expect(seen.byLabel.Type).toBeUndefined();
    await call("Mensualité", "onChange", 5000, null);
    await call("Prélevé le", "onChange", "5");
    await save();
    const own = () => lines().filter((l) => l.loanAccountId === loan);
    expect(own()).toMatchObject([
      { name: "Prêt travaux", kind: "bill", amount: 5000, dueDay: 5 },
    ]);
    expect(account(loan)?.startingBalance).toBe(100000);
    await form.unmount();
    // It has one now: the form no longer asks.
    seen.byLabel = {};
    const again = await mount(<AccountFormScreen mode="edit" id={loan} />);
    expect(seen.byLabel.Mensualité).toBeUndefined();
    await again.unmount();
    await undo();
    expect(own()).toEqual([]);
    expect(account(loan)).toMatchObject({ name: "Prêt travaux" });
  });

  it("takes back a pot with the money it was given", async () => {
    const create = vi.spyOn(localApi, "potsCreate");
    const form = await mount(
      <PotFormScreen mode="new" accountId={ids.accounts.livretA} />,
    );
    await call("Nom", "onChangeText", "Vélo");
    await call("Solde aujourd’hui", "onChange", 2000, null);
    await save();
    const id = create.mock.calls[0]?.[0].body.id as Id;
    expect(said().message).toBe("Poche ajoutée");
    await form.unmount();
    await undo();
    expect(seen.world?.store.state.get("pot", id)).toBeFalsy();
  });
});

describe("typing through a form (SY-82, SY-85)", () => {
  const next = () =>
    Object.fromEntries(
      Object.entries(seen.byLabel).flatMap(([label, p]) =>
        "ref" in p ? [[label, p.onNext !== undefined]] : [],
      ),
    );
  const focused = () =>
    Object.keys(seen.byLabel).filter((l) => seen.byLabel[l]?.autoFocus);

  it("a new account starts on its balance, a new pot on its name", async () => {
    let form = await mount(<AccountFormScreen mode="new" kind="loan" />);
    expect(next()).toEqual({
      Nom: true,
      "Reste à payer": true,
      Mensualité: false,
    });
    expect(focused()).toEqual(["Reste à payer"]);
    await form.unmount();
    seen.byLabel = {};
    form = await mount(<PotFormScreen mode="new" accountId={null} />);
    expect(next()).toEqual({
      Nom: true,
      "Solde aujourd’hui": true,
      Objectif: false,
    });
    expect(focused()).toEqual(["Nom"]);
    await form.unmount();
  });

  it("an edit opens with no keyboard", async () => {
    const form = await mount(<AccountFormScreen mode="edit" id={CARD} />);
    expect(next()).toEqual({ Nom: false });
    expect(focused()).toEqual([]);
    await form.unmount();
  });
});
