// Setup's last step on a real store (owner round 4, design §1.3, §7): the
// spec's screen on the 15th, the 5th, 31 December and 4 January; the pinned
// figure follows every tick and every amount, and is Home's once _Commencer_
// is pressed.
import type { Id, IsoDate, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { upsertBody } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { device } from "@/test/native-host";
import {
  type FirstMonthStore,
  firstMonthStore,
} from "../../home/first-month-store";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  world: null as FirstMonthStore | null,
  today: "",
  help: undefined as string | null | undefined,
  strip: null as Props | null,
  buttons: null as Props | null,
  boxes: new Map<string, Props>(),
  edits: new Map<string, Props>(),
  sheet: null as Props | null,
  field: null as Props | null,
  save: null as Props | null,
  saved: null as Promise<void> | null,
  retry: null as (() => Promise<unknown>) | null,
  left: 0,
  restart: false,
  texts: [] as string[],
  snackbars: [] as Props[],
  haptics: [] as string[],
}));

vi.mock("@/data/local-store/device", () => ({
  localController: () => seen.world?.controller,
  setLocalSession: () => {},
}));
vi.mock("react-native", async () => {
  const { reactNative, Text } = await import("@/test/native-host");
  return {
    ...reactNative,
    Text: (p: Props) => {
      if (typeof p.children === "string") seen.texts.push(p.children);
      return <Text {...p} />;
    },
  };
});
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../../pocket/MoneyText", () => ({ MoneyText: () => null }));
vi.mock("../../pocket/ResultStrip", () => ({
  ResultStrip: (p: Props) => {
    seen.strip = p;
    return null;
  },
}));
vi.mock("../../system/Checkbox", () => ({
  Checkbox: (p: Props) => {
    seen.boxes.set(p.label as string, p);
    return p.trailing as ReactNode;
  },
}));
vi.mock("../../system/IconButton", () => ({
  IconButton: (p: Props) => {
    seen.edits.set(p.label as string, p);
    return null;
  },
}));
vi.mock("../../system/haptics", () => ({
  haptic: (kind: string) => void seen.haptics.push(kind),
}));
vi.mock("../../system/AmountField", () => ({
  AmountField: (p: Props) => {
    seen.field = p;
    return null;
  },
}));
vi.mock("../../system/FormSheet", () => ({
  FormSheet: (p: Props) => {
    seen.sheet = p;
    return (
      <>
        {p.children as ReactNode}
        {(p.action as (close: () => void) => ReactNode)(
          p.onClose as () => void,
        )}
      </>
    );
  },
  SheetButton: (p: Props) => {
    seen.save = p;
    return null;
  },
}));
vi.mock("../../system/snackbar", () => ({
  useSnackbar: () => ({ show: (p: Props) => seen.snackbars.push(p) }),
}));
vi.mock("../../plan/useOnline", () => ({
  writeErrorMessage: (e: Error) => e.message,
}));
vi.mock("../frame", () => ({
  useSetup: () => ({ today: seen.today, restart: seen.restart }),
  useSetupNav: () => ({
    busy: false,
    errorBox: null,
    advance: (save: () => Promise<unknown>) => {
      seen.retry = save;
      seen.saved = save().then(() => {
        seen.left += 1;
      });
    },
  }),
  StepLayout: (p: {
    help?: string | null;
    children: ReactNode;
    before?: ReactNode;
    bottom: ReactNode;
  }) => {
    seen.help = p.help;
    return (
      <>
        {p.children}
        {p.before}
        {p.bottom}
      </>
    );
  },
  StepButtons: (p: Props) => {
    seen.buttons = p;
    return null;
  },
}));

const { BeginStep } = await import("./BeginStep");
const { localApi } = await import("../../plan/pocket-store");

const plain = (s: unknown) => String(s).replace(/[\u00a0\u202f]/g, " ");
let unmount: (() => Promise<void>) | null = null;

async function open(day: string, options?: { old?: boolean }) {
  const today = day as IsoDate;
  const world = await firstMonthStore(today, options);
  seen.world = world;
  seen.today = day;
  seen.boxes.clear();
  seen.edits.clear();
  const tree = await mount(<BeginStep />);
  unmount = tree.unmount;
  return world;
}
/** Calls a captured prop (`onPress`…) of a stub that rendered. */
function call(props: Props | null | undefined, name: string, ...a: unknown[]) {
  const fn = props?.[name];
  if (typeof fn !== "function") throw new Error(`no ${name}`);
  return fn(...a);
}
const ticked = () =>
  [...seen.boxes].map(([label, p]) => [plain(label), p.checked]);
const box = (label: string) => {
  const found = seen.boxes.get(label);
  if (!found) throw new Error(`no box ${label}`);
  return found;
};
const tick = (label: string, on: boolean) =>
  live(() => call(box(label), "onChange", on));
const type = async (button: string, cents: number) => {
  await live(() => call(seen.edits.get(button), "onPress"));
  await live(() => call(seen.field, "onChange", cents, null));
  await live(() => call(seen.save, "onPress"));
};
const commencer = () =>
  live(async () => {
    call(seen.buttons, "onContinue");
    await seen.saved;
  });

/** What Courses plans from the 15th: in the figure on every day it is 300 € × the days left ÷ 31. */
const COURSES = 20300;

describe("the last step (§1.3)", () => {
  beforeEach(() => {
    seen.left = 0;
    seen.restart = false;
    seen.snackbars = [];
    seen.haptics = [];
    seen.sheet = null;
    device.fontScale = 1;
  });
  afterEach(async () => {
    await unmount?.();
    unmount = null;
  });

  it("the 15th: the two lines to come, ticked; 1 084 − 203 of Courses = 881 €, then Home's hero", async () => {
    const world = await open("2026-12-15");
    expect(ticked()).toEqual([
      ["Téléphone, le 20", true],
      ["Épargne, le 28", true],
    ]);
    expect(box("Téléphone, le 20").accessibilityLabel).toBe(
      "Téléphone, le 20, 16 euros prévus",
    );
    expect(seen.help).toBeUndefined();
    expect(seen.strip).toMatchObject({
      label: "Reste à dépenser aujourd’hui",
      amount: 108400 - COURSES,
      kind: "real",
      size: "display",
    });
    expect(seen.buttons?.onSkip).toBeUndefined();
    await commencer();
    expect(seen.left).toBe(1);
    expect(world.left("2026-12-15" as IsoDate)).toBe(108400 - COURSES);
    expect(world.store.state.all("settings")[0]).toMatchObject({
      setupStep: null,
      setupDoneAt: expect.any(String),
    });
  });

  it("one more row, what Courses still plans; a short month reads Il manque", async () => {
    await open("2026-12-15");
    expect(seen.texts).toContain("Dépenses au fil du mois, encore prévues");
    await type("Modifier le solde de Compte courant", 0);
    // 50 − 16 − 100 − 203 = −269 €.
    expect(seen.strip).toMatchObject({ label: "Il manque", amount: 26900 });
  });

  it("a bill its pot pays: one more row gives back what the pot covers", async () => {
    const world = await open("2026-12-15");
    expect(seen.texts).not.toContain("Payé avec la poche Voyage");
    const { telephone, pot } = world.ids;
    await live(async () => {
      await world.api.potsPatch({
        params: { id: pot },
        body: { startingBalance: 400000 },
      });
      await world.api.linesPatch({
        params: { id: telephone },
        body: { paidFromPotId: pot },
      });
    });
    expect(seen.texts).toContain("Payé avec la poche Voyage");
    expect(seen.strip?.amount).toBe(110000 - COURSES);
  });

  it("Réessayer sends the balance corrected since, not the first press's", async () => {
    const world = await open("2026-12-15");
    const begin = vi
      .spyOn(localApi, "monthBegin")
      .mockRejectedValueOnce(new Error("disk"));
    await type("Modifier le solde de Espèces", 1000);
    await live(async () => {
      call(seen.buttons, "onContinue");
      const retry = seen.retry;
      await seen.saved?.catch(() => {});
      seen.retry = retry;
    });
    await type("Modifier le solde de Espèces", 2000);
    await live(async () => {
      await seen.retry?.();
    });
    expect(begin).toHaveBeenCalledTimes(2);
    begin.mockRestore();
    expect(world.left("2026-12-15" as IsoDate)).toBe(105400 - COURSES);
  });

  it("the figure follows a tick, a balance and an amount, then Home has it", async () => {
    const world = await open("2026-12-15");
    await tick("Téléphone, le 20", false);
    expect(seen.strip?.amount).toBe(110000 - COURSES);
    await tick("Téléphone, le 20", true);
    await type("Modifier le solde de Espèces", 2000);
    expect(seen.strip?.amount).toBe(105400 - COURSES);
    await type("Modifier le montant de Téléphone", 2050);
    expect(seen.sheet?.title).toBe("Téléphone, ce mois-ci");
    expect(seen.strip?.amount).toBe(104950 - COURSES);
    await commencer();
    expect(world.left("2026-12-15" as IsoDate)).toBe(104950 - COURSES);
    // This month only: the line keeps its amount.
    expect(world.store.state.get("line", world.ids.telephone)?.amount).toBe(
      1600,
    );
  });

  it("an amount left empty stays in the sheet with its message", async () => {
    await open("2026-12-15");
    await live(() =>
      call(seen.edits.get("Modifier le montant de Téléphone"), "onPress"),
    );
    await live(() => call(seen.field, "onChange", null, null));
    await live(() => call(seen.save, "onPress"));
    expect(seen.field?.errorText).toBe("Indique un montant");
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.strip?.amount).toBe(108400 - COURSES);
    // Corrected, it goes into the figure: nothing more is felt.
    await live(() => call(seen.field, "onChange", 2000, null));
    await live(() => call(seen.save, "onPress"));
    expect(seen.haptics).toEqual(["reject"]);
  });

  it("the 5th, the first day: today's lines unticked, with their sentence", async () => {
    const world = await open("2026-12-05");
    expect(ticked()).toEqual([
      ["Salaire, le 5", false],
      ["Loyer, le 5", false],
      ["Téléphone, le 20", true],
      ["Épargne, le 28", true],
    ]);
    expect(box("Loyer, le 5").supportingText).toBe(
      "Coche-le s’il n’est pas encore passé.",
    );
    expect(box("Téléphone, le 20").supportingText).toBeUndefined();
    await tick("Salaire, le 5", true);
    expect(box("Salaire, le 5").supportingText).toBeUndefined();
    expect(seen.strip?.amount).toBe(348400 - 30000);
    await commencer();
    expect(world.left("2026-12-05" as IsoDate)).toBe(348400 - 30000);
  });

  it("4 January: nothing to come, the balances and _Commencer_; the salary may be in already", async () => {
    const world = await open("2027-01-04");
    // Courses still plans 10 €: its row says it, no sentence does.
    expect(seen.help).toBeNull();
    expect(ticked()).toEqual([["Salaire, le 5", false]]);
    expect(seen.strip?.amount).toBe(120000 - 1000);
    await commencer();
    expect(world.left("2027-01-04" as IsoDate)).toBe(120000 - 1000);
  });

  it("nothing planned at all: the sentence says it", async () => {
    const world = await open("2027-01-04");
    await live(() =>
      world.api.linesDelete({ params: { id: world.ids.courses } }),
    );
    expect(seen.help).toBe("Rien d’autre n’est prévu ce mois-ci.");
  });

  it("31 December: the salary received early leaves the figure, whatever was received", async () => {
    const world = await open("2026-12-31");
    await type("Modifier le solde de Compte courant", 360000);
    expect(seen.strip?.amount).toBe(365000 - 4800);
    await tick("Salaire, le 5", true);
    expect(seen.strip?.amount).toBe(125000 - 4800);
    await type("Modifier le montant de Salaire", 245000);
    expect(seen.sheet?.title).toBe("Salaire");
    expect(seen.strip?.amount).toBe(120000 - 4800);
    await commencer();
    expect(world.left("2026-12-31" as IsoDate)).toBe(120000 - 4800);
    const row = world.store.state.all("transaction")[0];
    expect(row).toMatchObject({
      countsFor: "2027-01" as MonthKey,
      amount: 245000,
      beforePocket: true,
    });
  });

  // SY-40: Back to correct something, then this step again.
  it("a step left and opened again keeps its corrections", async () => {
    const world = await open("2026-12-15");
    await tick("Téléphone, le 20", false);
    await type("Modifier le solde de Espèces", 2000);
    const left = seen.strip?.amount;
    const again = async () => {
      await unmount?.();
      unmount = (await mount(<BeginStep />)).unmount;
    };
    await again();
    expect(box("Téléphone, le 20").checked).toBe(false);
    expect(seen.strip?.amount).toBe(left);
    // Corrected at step 2 meanwhile: that balance is the newer one.
    const especes = world.ids.especes;
    await live(() =>
      world.store.run({
        type: "account.patch",
        id: especes,
        body: { startingBalance: 7000 },
      }),
    );
    await again();
    expect(box("Téléphone, le 20").checked).toBe(false);
    expect(seen.strip?.amount).toBe(Number(left) + 5000);
    // Saved: nothing left to keep.
    await commencer();
    await again();
    expect(seen.boxes.get("Téléphone, le 20")?.checked).not.toBe(true);
  });

  it("setup's own end shows no snackbar", async () => {
    await open("2026-12-15");
    await commencer();
    expect(seen.snackbars).toEqual([]);
  });

  describe("a restart (§1.5)", () => {
    const today = "2026-12-15" as IsoDate;
    const restart = async () => {
      seen.restart = true;
      const world = await open("2026-12-15", { old: true });
      return world;
    };
    const undo = () =>
      live(async () => {
        const action = seen.snackbars[0]?.action as Props;
        call(action, "onPress");
        await vi.waitFor(() =>
          expect(seen.world?.store.state.all("firstMonth")).toEqual([]),
        );
      });

    it("shows the snackbar; _Annuler_ gives the old figure back", async () => {
      const world = await restart();
      // The old way: the salary and every bill of the month count.
      const before = world.left(today);
      expect(before).toBe(240000 - 78000 - 1600 - 10000 - 30000);
      expect(seen.strip?.amount).toBe(108400 - COURSES);
      await type("Modifier le solde de Compte courant", 110000);
      await commencer();
      expect(world.left(today)).toBe(103400 - COURSES);
      expect(seen.snackbars[0]).toMatchObject({
        message: "Ton mois part d’aujourd’hui",
        action: { label: "Annuler" },
      });
      await undo();
      expect(world.left(today)).toBe(before);
    });

    it("names the button _Repartir d’aujourd’hui_", async () => {
      await restart();
      expect(seen.buttons?.label).toBe("Repartir d’aujourd’hui");
    });

    it("what January already counts is shown apart and left out", async () => {
      seen.restart = true;
      const world = await firstMonthStore(today, { old: true });
      await world.store.run({
        type: "transaction.upsert",
        id: "01939a00-0000-7000-8000-00000000f003" as Id,
        body: upsertBody({
          type: "income",
          amount: 5000,
          date: today,
          countsFor: "2027-01" as MonthKey,
          accountId: world.ids.courant,
          lineId: null,
        }),
      });
      world.wait();
      seen.world = world;
      seen.today = today;
      unmount = (await mount(<BeginStep />)).unmount;
      expect(seen.texts).toContain("Déjà compté en janvier");
      expect(seen.strip?.amount).toBe(108400 - COURSES);
    });
  });
});
