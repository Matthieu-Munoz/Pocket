// Setup's last step on a real store (owner round 4, design §1.3, §7): the
// spec's screen on the 15th, the 5th, 31 December and 4 January; the pinned
// figure follows every tick and every amount, and is Home's once _Commencer_
// is pressed.
import type { IsoDate, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  help: undefined as string | undefined,
  strip: null as Props | null,
  buttons: null as Props | null,
  boxes: new Map<string, Props>(),
  edits: new Map<string, Props>(),
  sheet: null as Props | null,
  field: null as Props | null,
  save: null as Props | null,
  saved: null as Promise<void> | null,
  left: 0,
}));

vi.mock("@/data/local-store/device", () => ({
  localController: () => seen.world?.controller,
  setLocalSession: () => {},
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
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
vi.mock("../../system/AmountField", () => ({
  AmountField: (p: Props) => {
    seen.field = p;
    return null;
  },
}));
vi.mock("../../plan/FormSheet", () => ({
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
vi.mock("../frame", () => ({
  useSetup: () => ({ today: seen.today }),
  useSetupNav: () => ({
    busy: null,
    errorBox: null,
    advance: (_kind: string, save: () => Promise<unknown>) => {
      seen.saved = save().then(() => {
        seen.left += 1;
      });
    },
  }),
  StepLayout: (p: {
    help?: string;
    children: ReactNode;
    bottom: ReactNode;
  }) => {
    seen.help = p.help;
    return (
      <>
        {p.children}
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

describe("the last step (§1.3)", () => {
  beforeEach(() => {
    seen.left = 0;
    seen.sheet = null;
    device.fontScale = 1;
  });
  afterEach(async () => {
    await unmount?.();
    unmount = null;
  });

  it("the 15th: the two lines to come, ticked; 1 084 €, then Home's hero", async () => {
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
      amount: 108400,
      kind: "real",
      size: "display",
    });
    expect(seen.buttons?.onSkip).toBeUndefined();
    await commencer();
    expect(seen.left).toBe(1);
    expect(world.left("2026-12-15" as IsoDate)).toBe(108400);
    expect(world.store.state.all("settings")[0]).toMatchObject({
      setupStep: null,
      setupDoneAt: expect.any(String),
    });
  });

  it("the figure follows a tick, a balance and an amount, then Home has it", async () => {
    const world = await open("2026-12-15");
    await tick("Téléphone, le 20", false);
    expect(seen.strip?.amount).toBe(110000);
    await tick("Téléphone, le 20", true);
    await type("Modifier le solde de Espèces", 2000);
    expect(seen.strip?.amount).toBe(105400);
    await type("Modifier le montant de Téléphone", 2050);
    expect(seen.sheet?.title).toBe("Téléphone, ce mois-ci");
    expect(seen.strip?.amount).toBe(104950);
    await commencer();
    expect(world.left("2026-12-15" as IsoDate)).toBe(104950);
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
    expect(seen.strip?.amount).toBe(108400);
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
    expect(seen.strip?.amount).toBe(348400);
    await commencer();
    expect(world.left("2026-12-05" as IsoDate)).toBe(348400);
  });

  it("4 January: nothing to come, the balances and _Commencer_; the salary may be in already", async () => {
    const world = await open("2027-01-04");
    expect(seen.help).toBe("Rien d’autre n’est prévu ce mois-ci.");
    expect(ticked()).toEqual([["Salaire, le 5", false]]);
    expect(seen.strip?.amount).toBe(120000);
    await commencer();
    expect(world.left("2027-01-04" as IsoDate)).toBe(120000);
  });

  it("31 December: the salary received early leaves the figure, whatever was received", async () => {
    const world = await open("2026-12-31");
    await type("Modifier le solde de Compte courant", 360000);
    expect(seen.strip?.amount).toBe(365000);
    await tick("Salaire, le 5", true);
    expect(seen.strip?.amount).toBe(125000);
    await type("Modifier le montant de Salaire", 245000);
    expect(seen.sheet?.title).toBe("Salaire");
    expect(seen.strip?.amount).toBe(120000);
    await commencer();
    expect(world.left("2026-12-31" as IsoDate)).toBe(120000);
    const row = world.store.state.all("transaction")[0];
    expect(row).toMatchObject({
      countsFor: "2027-01" as MonthKey,
      amount: 245000,
      beforePocket: true,
    });
  });
});
