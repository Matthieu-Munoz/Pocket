// Setup's step 2 (onboarding design § Setup), on a real store: the balances
// are typed in the rows and wait for _Continuer_; the name opens the
// account's sheet; a loan keeps its own. The faults the web's review found
// are each held here: a balance typed for an account that has moved, an
// amount that can't be read, the sheet opened on a row in error, a loan
// before any account, a retry.
import { ACCOUNTS_COPY, type Cents, type Id, newId } from "@pocket/shared";
import { type ReactNode, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { device, render, type Tree, View } from "@/test/native-host";
import { InSetup, type SetupWorld, settle, setupWorld } from "../test-world";

type Props = Record<string, unknown>;
type Field = Props & {
  value: number | null;
  errorText: string | null;
  onChange: (cents: number | null, error: string | null) => void;
  /** An amount's text as drawn, and a keystroke or a paste in it. */
  text: string;
  refused: string | null;
  write: (next: string) => void;
};
const seen = vi.hoisted(() => ({
  world: null as unknown as { store: unknown; api: Record<string, unknown> },
  /** What is on screen now, by its words. */
  fields: new Map<string, Record<string, unknown>>(),
  buttons: new Map<string, () => void>(),
  pressed: new Map<string, () => void>(),
  sheet: null as { title: string; dirty: boolean } | null,
  told: [] as string[],
  retry: null as (() => void) | null,
  focused: [] as string[],
  haptics: [] as string[],
  announced: [] as string[],
  went: [] as unknown[],
  said: [] as { message: string; action?: { onPress: () => void } }[],
}));
const nothing = () => null;

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    AccessibilityInfo: {
      ...reactNative.AccessibilityInfo,
      announceForAccessibility: (text: string) => seen.announced.push(text),
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("expo-router", () => ({
  router: { setParams: (to: unknown) => void seen.went.push(to) },
}));
vi.mock("@/data/local-store", () => ({
  useLocalStore: () => seen.world.store,
}));
vi.mock("../../plan/pocket-store", () => ({
  localApi: new Proxy({}, { get: (_, name: string) => seen.world.api[name] }),
}));
vi.mock("../../plan/useOnline", () => ({
  writeErrorMessage: (error: Error) => error.message,
}));
vi.mock("../../objects/focus", () => ({
  focusOn: (view: () => { focus?: () => void } | null) =>
    setTimeout(() => view()?.focus?.()),
}));
vi.mock("../../system/BottomBar", () => ({
  BottomBar: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../../system/Screen", () => ({
  ScreenScrollView: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../../system/SharedAxis", () => ({ SharedAxis: nothing }));
vi.mock("../../system/FormSheet", () => ({
  FormSheet: (p: Props) => {
    useEffect(() => {
      seen.sheet = { title: p.title as string, dirty: p.dirty as boolean };
      return () => {
        seen.sheet = null;
      };
    });
    return (
      <>
        {p.children as ReactNode}
        {(p.action as (close: () => void) => ReactNode)(
          p.onClose as () => void,
        )}
      </>
    );
  },
  SheetButton: (p: { label: string; onPress: () => void }) => {
    useOn(seen.buttons, p.label, p.onPress);
    return null;
  },
}));
/** Kept in `map` for as long as it is drawn. */
function useOn<T>(map: Map<string, T>, label: string, value: T) {
  useEffect(() => {
    map.set(label, value);
    return () => {
      if (map.get(label) === value) map.delete(label);
    };
  });
}
vi.mock("../../system/Button", () => ({
  Button: (p: { label: string; onPress: () => void }) => {
    useOn(seen.buttons, p.label, p.onPress);
    return null;
  },
}));
const typed = (p: Props) => {
  useOn(seen.fields, p.label as string, p);
  useEffect(() => {
    const ref = p.ref as ((input: unknown) => void) | undefined;
    ref?.({ focus: () => seen.focused.push(p.label as string) });
    return () => ref?.(null);
  });
  return <View testID={`field-${p.label}`} />;
};
// The text is the real one: it is kept beside the form's cents.
vi.mock("../../system/AmountField", async () => {
  const { useAmountText } = await import("../../system/useAmountText");
  return {
    AmountField: (p: Field & { optional?: boolean; blank?: boolean }) => {
      const [text, write, { refused }] = useAmountText(
        p.value as Cents | null,
        p.onChange,
        { ...p, optional: p.optional || p.blank },
      );
      return typed({ ...p, text, write, refused });
    },
  };
});
vi.mock("../../system/TextField", () => ({ TextField: typed }));
vi.mock("../../system/SelectField", () => ({ SelectField: typed }));
vi.mock("../../system/Switch", () => ({ Switch: typed }));
vi.mock("../../system/FormError", () => ({
  FormError: (p: { message: string | null; onRetry?: () => void }) => {
    if (p.message) {
      seen.told.push(p.message);
      if (p.onRetry) seen.retry = p.onRetry;
    }
    return null;
  },
}));
vi.mock("../../system/haptics", () => ({
  haptic: (kind: string) => void seen.haptics.push(kind),
}));
vi.mock("../../system/snackbar", () => ({
  useSnackbar: () => ({ show: (p: never) => seen.said.push(p) }),
}));
vi.mock("../../system/Icon", () => ({ Icon: nothing }));
vi.mock("../../objects/Dashes", () => ({ Dashes: nothing }));
vi.mock("../../system/RingPressable", () => ({
  RingPressable: (p: Props) => {
    // A choice (`Pick`) says the kind, as the row's name may: _+ Espèces_.
    const label = `${p.layer === false ? "+ " : ""}${p.accessibilityLabel}`;
    useOn(seen.pressed, label, p.onPress as () => void);
    useEffect(() => {
      const ref = p.ref as ((view: unknown) => void) | undefined;
      ref?.({ focus: () => seen.focused.push(label) });
      return () => ref?.(null);
    });
    return <View {...p} />;
  },
}));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SetupProvider } = await import("../frame");
const { AccountsStep } = await import("./AccountsStep");

let world: SetupWorld;
let root: Awaited<ReturnType<typeof mount>> | null = null;
const open = async () => {
  root = await mount(
    <InSetup world={world} step="accounts" Provider={SetupProvider}>
      <AccountsStep />
    </InSetup>,
  );
};
const close = async () => {
  await root?.unmount();
  root = null;
};

beforeEach(async () => {
  world = await setupWorld();
  seen.world = world as never;
  for (const map of [seen.fields, seen.buttons, seen.pressed]) map.clear();
  seen.sheet = null;
  seen.retry = null;
  for (const list of [
    seen.told,
    seen.focused,
    seen.haptics,
    seen.announced,
    seen.went,
    seen.said,
  ])
    list.length = 0;
});
afterEach(async () => {
  await close();
  device.fontScale = 1;
});

const field = (label: string) => {
  const found = seen.fields.get(label);
  if (!found) throw new Error(`no field ${label}: ${[...seen.fields.keys()]}`);
  return found as Field;
};
const type = (
  label: string,
  cents: number | null,
  error: string | null = null,
) => live(() => field(label).onChange(cents, error));
const press = async (label: string) => {
  const on =
    seen.buttons.get(label) ??
    seen.pressed.get(label) ??
    [...seen.pressed].find(([l]) => l.startsWith(`${label}, `))?.[1] ??
    seen.pressed.get(`+ ${label}`);
  if (!on)
    throw new Error(
      `no ${label}: ${[...seen.buttons.keys(), ...seen.pressed.keys()].join(" | ")}`,
    );
  await live(() => on());
  await settle();
};
const balances = async () =>
  (await world.accounts()).map((a) => [a.name, a.balance]);
const stored = async (
  kind: "current" | "savings" | "loan",
  name: string,
  balance: number,
) => {
  const id = newId();
  await world.run({
    type: "account.create",
    body: {
      id,
      name,
      kind,
      startingBalance: balance as Cents,
      startingDate: "2026-12-10" as never,
    },
  });
  return id as Id;
};
const NO = "Indique un montant";

describe("step 2 before anything is stored", () => {
  it("Compte courant is there, empty; the other kinds are one tap away", async () => {
    await open();
    expect([...seen.fields.keys()]).toEqual(["Compte courant"]);
    expect(field("Compte courant")).toMatchObject({
      value: null,
      inRow: true,
      blank: true,
      placeholder: "0",
      allowNegative: true,
      allowZero: true,
    });
    expect([...seen.pressed.keys()]).toEqual([
      "Compte courant",
      "+ Compte épargne",
      "+ Titres-restaurant",
      "+ Espèces",
      "+ Prêt",
    ]);
    // No keyboard comes up by itself.
    expect(field("Compte courant").autoFocus).toBe(false);
  });

  it("a kind tapped is a row at once, its balance waiting for the keyboard", async () => {
    await open();
    await press("Compte épargne");
    expect(field("Compte épargne")).toMatchObject({
      value: null,
      autoFocus: true,
    });
    expect(seen.pressed.has("+ Compte épargne")).toBe(false);
    expect(seen.sheet).toBeNull();
    expect(world.ran.filter((c) => c.type === "account.create")).toEqual([]);
    // _Suivant_ goes down the rows, the last is _Terminé_.
    (field("Compte courant").onNext as () => void)();
    expect(seen.focused).toEqual(["Compte épargne"]);
    expect(field("Compte épargne").onNext).toBeUndefined();
  });

  it("Continuer saves them once, an empty balance as 0, and goes on", async () => {
    await open();
    await type("Compte courant", 148235);
    await press("Compte épargne");
    await press("Continuer");
    expect(await balances()).toEqual([
      ["Compte courant", 148235],
      ["Compte épargne", 0],
    ]);
    expect(seen.went).toEqual([{ step: "lines" }]);
  });

  it("what was typed waits for the way back", async () => {
    await open();
    await type("Compte courant", 5000);
    await press("Espèces");
    await close();
    await open();
    expect(field("Compte courant").value).toBe(5000);
    expect(seen.fields.has("Espèces")).toBe(true);
    expect(await balances()).toEqual([]);
  });

  it("a failure halfway, a change, then Réessayer: each once, as typed now", async () => {
    await open();
    await type("Compte courant", 148235);
    await press("Compte épargne");
    world.failAt(2);
    await press("Continuer");
    expect(seen.told.at(-1)).toBe("down");
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.went).toEqual([]);
    world.heal();
    const [current] = await world.accounts();
    await live(() => world.spend(current?.id as Id, 2000));
    await type("Compte épargne", 620000);
    await live(() => seen.retry?.());
    await settle();
    expect(await balances()).toEqual([
      ["Compte courant", 148235],
      ["Compte épargne", 620000],
    ]);
    expect(seen.went).toEqual([{ step: "lines" }]);
  });

  it("the one row taken away: Continuer says what is missing", async () => {
    await open();
    await press("Compte courant");
    expect(seen.sheet?.title).toBe("Compte courant");
    await press("Supprimer");
    expect(seen.fields.size).toBe(0);
    // Nothing was stored: no snackbar. TalkBack goes to its choice.
    expect(seen.said).toEqual([]);
    expect(seen.focused.at(-1)).toBe("+ Compte courant");
    await press("Continuer");
    expect(seen.told).toEqual(["Ajouter un compte"]);
    expect(seen.went).toEqual([]);
  });
});

describe("an amount that can't be read is no 0", () => {
  it("in a row: said once Continuer is pressed, nothing stored, then fixed", async () => {
    await open();
    await press("Compte épargne");
    await type("Compte épargne", null, NO);
    expect(field("Compte épargne").errorText).toBeNull();
    await press("Continuer");
    expect(field("Compte épargne").errorText).toBe(NO);
    expect(seen.focused.at(-1)).toBe("Compte épargne");
    expect(seen.haptics).toEqual(["reject"]);
    expect(await balances()).toEqual([]);
    expect(seen.went).toEqual([]);
    await type("Compte épargne", 5000);
    await press("Continuer");
    expect((await balances())[1]).toEqual(["Compte épargne", 5000]);
  });

  it("doesn't wait for the way back: the stored balance shows again", async () => {
    await stored("current", "Compte courant", 30000);
    await open();
    await type("Compte courant", 100);
    await type("Compte courant", null, NO);
    expect(field("Compte courant").value).toBeNull();
    await close();
    await open();
    expect(field("Compte courant").value).toBe(30000);
    await press("Continuer");
    expect(await balances()).toEqual([["Compte courant", 30000]]);
  });

  it("nor on Réessayer, for one typed since the failure", async () => {
    await open();
    await type("Compte courant", 1000);
    world.failAt(1);
    await press("Continuer");
    world.heal();
    await type("Compte courant", null, NO);
    await live(() => seen.retry?.());
    await settle();
    expect(await balances()).toEqual([]);
    expect(field("Compte courant").errorText).toBe(NO);
    expect(seen.went).toEqual([]);
  });

  for (const already of [false, true])
    it(`its sheet shows no 0 and saves none; a good balance there clears the row (${already ? "stored" : "waiting"})`, async () => {
      if (already) await stored("current", "Compte courant", 30000);
      await open();
      await type("Compte courant", null, NO);
      await press("Continuer");
      await press("Compte courant");
      expect(field("Solde aujourd’hui")).toMatchObject({
        value: null,
        errorText: NO,
      });
      await press("Enregistrer");
      expect(seen.sheet).not.toBeNull();
      expect(field("Solde aujourd’hui").errorText).toBe(NO);
      expect(await balances()).toEqual(
        already ? [["Compte courant", 30000]] : [],
      );
      await type("Solde aujourd’hui", 45000);
      await press("Enregistrer");
      expect(seen.sheet).toBeNull();
      expect(field("Compte courant")).toMatchObject({
        value: 45000,
        errorText: null,
      });
      await press("Continuer");
      expect(await balances()).toEqual([["Compte courant", 45000]]);
      expect(seen.went).toEqual([{ step: "lines" }]);
    });
});

describe("a balance emptied in the sheet of a row in error", () => {
  const write = (label: string, text: string) =>
    live(() => field(label).write(text));

  for (const [what, texts] of [
    ["refused as it was pasted", ["12", "abc def"]],
    ["typed and not read", ["1", "1,", "1,2", "1,2,"]],
  ] as const)
    for (const already of [false, true])
      it(`is 0 in the row too: one ${what} (${already ? "stored" : "waiting"})`, async () => {
        if (already) await stored("current", "Compte courant", 30000);
        await open();
        if (already) await write("Compte courant", "");
        for (const text of texts) await write("Compte courant", text);
        expect(field("Compte courant").text).toBe(
          what === "typed and not read" ? "1,2," : "12",
        );
        await press("Compte courant");
        await write("Solde aujourd’hui", "5");
        await write("Solde aujourd’hui", "");
        await press("Enregistrer");
        expect(seen.sheet).toBeNull();
        expect(field("Compte courant")).toMatchObject({
          text: "0",
          refused: null,
          errorText: null,
        });
        await press("Continuer");
        expect(await balances()).toEqual([["Compte courant", 0]]);
      });
});

describe("accounts already stored, and moved since", () => {
  it("the balance typed in the row is today's", async () => {
    const id = await stored("current", "Compte courant", 100000);
    await world.spend(id, 2500);
    await open();
    expect(field("Compte courant").value).toBe(97500);
    await type("Compte courant", 80000);
    await press("Continuer");
    expect(await balances()).toEqual([["Compte courant", 80000]]);
  });

  it("nor touched, it isn't written again", async () => {
    const id = await stored("current", "Compte courant", 100000);
    await world.spend(id, 2500);
    await open();
    world.ran.length = 0;
    await press("Continuer");
    expect(world.ran.map((c) => c.type)).toEqual(["setup.patch"]);
  });

  it("the balance saved in its sheet is today's, a typed one waiting or not", async () => {
    const id = await stored("current", "Compte courant", 100000);
    await world.spend(id, 2500);
    await open();
    await type("Compte courant", 1);
    await press("Compte courant");
    expect(field("Solde aujourd’hui").value).toBe(1);
    await type("Solde aujourd’hui", 80000);
    await press("Enregistrer");
    expect(await balances()).toEqual([["Compte courant", 80000]]);
    expect(seen.haptics).toEqual(["confirm"]);
    // The row has let its own go: Continuer changes nothing back.
    await press("Continuer");
    expect(await balances()).toEqual([["Compte courant", 80000]]);
  });

  it("refused, the sheet stays with what was typed, and saves on another press", async () => {
    await stored("current", "Compte courant", 100000);
    await open();
    await press("Compte courant");
    await type("Solde aujourd’hui", 80000);
    world.failAt(1);
    await press("Enregistrer");
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.sheet).not.toBeNull();
    world.heal();
    await press("Enregistrer");
    expect(await balances()).toEqual([["Compte courant", 80000]]);
  });

  it("without a name: one reject, and nothing is sent", async () => {
    await stored("current", "Compte courant", 100000);
    await open();
    await press("Compte courant");
    world.ran.length = 0;
    await live(() =>
      (field("Nom").onChangeText as unknown as (t: string) => void)(" "),
    );
    await press("Enregistrer");
    expect(world.ran).toEqual([]);
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.sheet?.title).toBe("Compte courant");
  });

  it("goes from its sheet, and Annuler brings it back; one that can't says why there", async () => {
    await stored("current", "Compte courant", 100000);
    await stored("savings", "Livret A", 5000);
    await open();
    await press("Livret A");
    await press("Supprimer");
    expect(await balances()).toEqual([["Compte courant", 100000]]);
    expect(seen.said[0]?.message).toBe("Compte supprimé");
    await live(() => seen.said[0]?.action?.onPress());
    await settle();
    expect((await balances()).length).toBe(2);
    await live(() => seen.said[0]?.action);
    // The default one, alone.
    await press("Livret A");
    await press("Supprimer");
    await press("Compte courant");
    await press("Supprimer");
    expect(seen.sheet?.title).toBe("Compte courant");
    expect(seen.told).toContain(ACCOUNTS_COPY.defaultAccountReason);
    expect(await balances()).toEqual([["Compte courant", 100000]]);
  });
});

describe("a stored account taken away", () => {
  it("a loan goes too, and a second tap as its sheet leaves does nothing more", async () => {
    await stored("current", "Compte courant", 100000);
    await stored("loan", "Prêt auto", 324000);
    await open();
    await press("Prêt auto");
    const remove = seen.buttons.get("Supprimer");
    await live(() => {
      remove?.();
      remove?.();
    });
    await settle();
    expect(await balances()).toEqual([["Compte courant", 100000]]);
    expect(seen.said.map((s) => s.message)).toEqual(["Compte supprimé"]);
    expect(seen.focused.at(-1)).toBe("+ Prêt");
  });

  it("refused by the write itself: why, and no Annuler", async () => {
    await stored("current", "Compte courant", 100000);
    await stored("savings", "Livret A", 5000);
    await open();
    await press("Livret A");
    world.failAt(1);
    await press("Supprimer");
    expect(seen.said).toEqual([{ message: "down" }]);
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.fields.has("Livret A")).toBe(true);
  });
});

describe("the account by default", () => {
  const isDefault = () => field("Compte par défaut");

  it("is the first, until another is chosen in its sheet", async () => {
    await open();
    await press("Espèces");
    await press("Compte courant");
    expect(isDefault()).toMatchObject({ checked: true, disabled: true });
    await press("Enregistrer");
    await press("Espèces");
    expect(isDefault()).toMatchObject({ checked: false, disabled: false });
    await live(() =>
      (isDefault().onChange as unknown as (on: boolean) => void)(true),
    );
    await press("Enregistrer");
    await press("Continuer");
    const cash = (await world.accounts()).find((a) => a.kind === "cash");
    expect(world.defaultId()).toBe(cash?.id);
  });
});

describe("a loan", () => {
  const fill = async () => {
    await press("Prêt");
    await type("Reste à payer", 324000);
    await type("Mensualité", 21600);
    await live(() =>
      (field("Prélevé le").onChange as unknown as (v: string) => void)("10"),
    );
  };

  it("saves before any account is stored, with its payment", async () => {
    await open();
    await fill();
    await press("Enregistrer");
    expect(seen.sheet).toBeNull();
    expect(await balances()).toEqual([["Prêt", 324000]]);
    expect(world.lines()).toHaveLength(1);
    expect(world.lines()[0]).toMatchObject({ amount: 21600, dueDay: 10 });
    // Compte courant still waits in its row, and saves after it.
    await type("Compte courant", 1000);
    await press("Continuer");
    expect((await balances()).map((b) => b[1])).toEqual([324000, 1000]);
  });

  it("its payment lost on the way: another press leaves one of each", async () => {
    await open();
    await fill();
    world.failAt(3, true);
    await press("Enregistrer");
    expect(seen.sheet).not.toBeNull();
    world.heal();
    await press("Enregistrer");
    expect(await balances()).toEqual([["Prêt", 324000]]);
    expect(world.lines()).toHaveLength(1);
  });

  it("a Mensualité that can't be read stops the save (KD3)", async () => {
    await open();
    await press("Prêt");
    await type("Reste à payer", 324000);
    await type("Mensualité", null, NO);
    await press("Enregistrer");
    expect(await balances()).toEqual([]);
    expect(field("Mensualité")).toMatchObject({
      errorText: NO,
      optional: true,
    });
    expect(seen.haptics).toEqual(["reject"]);
  });

  it("left empty, what is left to pay is asked for: a loan of 0 is none", async () => {
    await open();
    await press("Prêt");
    expect(field("Reste à payer").autoFocus).toBe(true);
    await press("Enregistrer");
    expect(field("Reste à payer").errorText).toBe(NO);
    expect(await balances()).toEqual([]);
  });
});

// The rows as drawn: `bootstrapFixture`'s accounts.
describe("the rows", () => {
  const draw = (fontScale = 1) => {
    device.fontScale = fontScale;
    const data = applyQueue(bootstrapFixture(), emptyQueue());
    return render(
      <SetupProvider
        value={
          {
            step: "accounts",
            data,
            today: "2026-12-10",
            current: "2026-12",
            rules: data.rules,
            help: "",
            restart: false,
          } as never
        }
      >
        <AccountsStep />
      </SetupProvider>,
    );
  };
  const rowOf = (tree: Tree, name: string) => {
    let at = tree.text(name);
    while (at.style.minHeight !== 56) at = tree.parentOf(at);
    return at;
  };
  const button = (tree: Tree, name: string) => {
    let at = tree.text(name);
    while (at.props.accessibilityRole !== "button") at = tree.parentOf(at);
    return at;
  };

  it("say the name, then a word that never repeats it (audit S8)", () => {
    const tree = draw();
    const label = (name: string) => button(tree, name).props.accessibilityLabel;
    // One current account: no word on it.
    expect(label("Compte courant")).toBe("Compte courant");
    expect(label("Livret A")).toBe("Livret A, Compte épargne");
    expect(label("Espèces")).toBe("Espèces");
  });

  it("put the loans under their own Prêts heading, after the accounts (S7)", () => {
    const tree = draw();
    const heading = tree.text("Prêts");
    expect(heading.props.accessibilityRole).toBe("header");
    expect(heading.id).toBeGreaterThan(tree.text("Livret A").id);
    expect(tree.text("Prêt auto").id).toBeGreaterThan(heading.id);
    expect(button(tree, "Prêt auto").props.accessibilityLabel).toMatch(
      /^Prêt auto, Reste à payer, .+ euros/,
    );
  });

  it("are the prototype's: 56 high, 6 in, a hairline between two", () => {
    const tree = draw();
    const first = rowOf(tree, "Compte courant");
    expect(first.style).toMatchObject({
      minHeight: 56,
      paddingHorizontal: 6,
      columnGap: 12,
    });
    expect(first.style.borderTopWidth).toBeUndefined();
    expect(rowOf(tree, "Livret A").style.borderTopWidth).toBe(1);
  });

  it("hold the balance beside the name, under it from 130 %, nothing cut", () => {
    expect(rowOf(draw(1), "Livret A").style.flexWrap).toBeUndefined();
    for (const scale of [Math.fround(1.3), 2]) {
      const tree = draw(scale);
      expect(rowOf(tree, "Livret A").style.flexWrap).toBe("wrap");
      // Its width, not a basis, and no shrinking: the balance has to wrap.
      const name = button(tree, "Livret A").style;
      expect(name.width).toBe("100%");
      expect(name.flexShrink).toBeUndefined();
      expect(tree.text("Livret A").props.numberOfLines).toBeUndefined();
    }
  });
});
