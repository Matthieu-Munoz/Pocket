// A paste that is no amount leaves the one on screen, says why, and lets no
// form save it until it is edited or changed from outside
// (AUDIT/keel/decisions.md KD3): the forms with the text field, Plan's big
// figure and the sheets with Pocket's keys, each through its own button.
import type { Cents, Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { type ReactNode, useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { CATCHER } from "./add/keypad-input";

type Input = {
  value: string;
  testID?: string;
  accessibilityHint?: string;
  onChangeText: (text: string) => void;
};
const ui = vi.hoisted(() => ({
  field: null as null | Input,
  catcher: null as null | Input,
  button: null as null | { onPress: () => void; disabled?: boolean },
  presses: new Map<string, () => void>(),
  words: [] as string[],
}));

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    TextInput: (p: Input) => {
      if (p.testID === "amount-catcher") ui.catcher = p;
      else ui.field = p;
      return null;
    },
    Text: (p: { children?: ReactNode }) => {
      if (typeof p.children === "string") ui.words.push(p.children);
      return <reactNative.Text {...p} />;
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("./objects/testing").then((m) => m.reanimated()),
);
vi.mock("expo-clipboard", () => ({}));
vi.mock("./system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("./system/haptics", () => ({ haptic: () => {} }));
vi.mock("./system/Icon", () => ({ Icon: () => null }));
vi.mock("./system/Reveal", () => ({
  Reveal: (p: { open: boolean; children: ReactNode }) =>
    p.open ? p.children : null,
}));
vi.mock("./system/CrossFade", () => ({
  CrossFade: (p: { children: ReactNode }) => p.children,
}));
const press = (p: { label?: string; accessibilityLabel?: string }) => {
  const { onPress } = p as { onPress: () => void };
  ui.presses.set(p.label ?? p.accessibilityLabel ?? "", onPress);
  return null;
};
vi.mock("./system/IconButton", () => ({ IconButton: press }));
vi.mock("./system/PressBase", () => ({ PressBase: press }));
vi.mock("./system/RingPressable", () => ({ RingPressable: press }));
vi.mock("./system/Button", () => ({ Button: press }));
vi.mock("./system/BottomBar", () => ({}));
vi.mock("./system/SelectField", () => ({ SelectField: () => null }));
vi.mock("./system/Chevron", () => ({}));
vi.mock("./system/FormError", () => ({ FormError: () => null }));
vi.mock("./system/FormSheet", () => ({
  FormSheet: (p: {
    children: ReactNode;
    action: (close: () => void) => ReactNode;
  }) => (
    <>
      {p.children}
      {p.action(() => {})}
    </>
  ),
  SheetButton: (p: { onPress: () => void; disabled?: boolean }) => {
    ui.button = p;
    return null;
  },
}));
vi.mock("./pocket/ResultStrip", () => ({ ResultStrip: () => null }));
vi.mock("@/data/local-store", () => ({}));
vi.mock("./plan/pocket-store", () => ({
  usePocketData: () => ({ data: { rules: exampleWorld.rules, closes: [] } }),
}));
vi.mock("./plan/use-month-plan", () => ({ useLineMonthPlan: () => null }));
vi.mock("./plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("./theme", async () => {
  const { themeFor } = await import("./theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountSheet } = await import("./close/AmountSheet");
const { OverrideSheet } = await import("./plan/OverrideSheet");
const { EditorAmount } = await import("./plan/PlanEditorParts");

const WHY = "Indique un montant";
const type = (text: string) => live(() => ui.field?.onChangeText(text));
const paste = (text: string) =>
  live(() => ui.catcher?.onChangeText(CATCHER + text));
/** The one button that saves: a disabled one takes no press. */
const save = () =>
  live(() => {
    if (!ui.button?.disabled) ui.button?.onPress();
  });

beforeEach(() => {
  ui.words = [];
  ui.presses.clear();
});

it("a form with the text field: _Changer pour un mois_", async () => {
  const saved = vi.fn(async () => {});
  const DEC = "2026-12" as MonthKey;
  const root = await mount(
    <OverrideSheet
      line={exampleWorld.lines.find((l) => l.name === "Loyer") as Line}
      month={DEC}
      current={DEC}
      onClose={() => {}}
      onSave={saved}
    />,
  );
  await type("120");
  await type("bonjour");
  expect(ui.field?.value).toBe("120");
  await save();
  expect(saved).not.toHaveBeenCalled();
  expect(ui.field?.accessibilityHint).toBe(WHY);
  await type("12");
  await save();
  expect(saved).toHaveBeenCalledExactlyOnceWith(DEC, 1200);
  await root.unmount();
});

it("a sheet with Pocket's keys, a balance: its sign is an edit too", async () => {
  const saved = vi.fn();
  const root = await mount(
    <AmountSheet
      title="Ta banque affiche"
      label="Montant en euros"
      start={null}
      hint={() => null}
      button="Corriger le solde"
      sign="any"
      onDone={saved}
      onClose={() => {}}
    />,
  );
  await paste("45,20");
  expect(ui.button?.disabled).toBe(false);
  await paste("bonjour");
  expect(ui.words).toContain(WHY);
  expect(ui.button?.disabled).toBe(true);
  await save();
  expect(saved).not.toHaveBeenCalled();
  await live(() => ui.presses.get("Changer de signe")?.());
  expect(ui.button?.disabled).toBe(false);
  await save();
  expect(saved).toHaveBeenCalledExactlyOnceWith(-4520);
  await root.unmount();
});

let form = { value: 6800 as Cents | null, error: null as string | null };
let shown = "";
function Editor({ tried }: { tried: boolean }) {
  const [state, setState] = useState(form);
  form = state;
  shown = tried && state.value === null ? (state.error ?? "") : "";
  return (
    <EditorAmount
      steps
      disabled={false}
      value={state.value}
      error={shown || undefined}
      onChange={(value, error) => setState({ value, error })}
    />
  );
}

it("Plan's figure: one line under it, and a step goes on from what is there", async () => {
  const root = await mount(<Editor tried={false} />);
  await type("bonjour");
  expect(form).toEqual({ value: null, error: WHY });
  ui.words = [];
  // Saved now, the form has an error of its own: still one line.
  await root.rerender(<Editor tried />);
  expect(shown).toBe(WHY);
  expect(ui.words.filter((word) => word === WHY)).toHaveLength(1);
  // 68 stayed: a step more is 69, not 0,50.
  ui.words = [];
  await live(() => ui.presses.get("Augmenter")?.());
  expect(form).toEqual({ value: 6900, error: null });
  expect(ui.field?.value).toBe("69");
  expect(ui.words).not.toContain(WHY);
  await root.unmount();
});
