// The one amount a close or a Point sheet asks for. Clôture's _Autre montant_
// takes a positive amount only; Point's _Non, corriger_ takes any bank
// balance, 0 € or below zero with the _Solde négatif_ switch (09-content
// § balance correction switch; the old check-in field's `allowNegative`).
import type { Cents } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  key: null as null | ((k: string) => void),
  button: null as Props | null,
  sign: null as Props | null,
  entry: null as Props | null,
  sheet: null as Props | null,
  filled: undefined as number | null | undefined,
}));

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return reactNative;
});
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    children: ReactNode;
    action: (close: () => void) => ReactNode;
    keypad: (inset: number) => ReactNode;
  }) => {
    seen.sheet = p;
    return (
      <>
        {p.children}
        {p.keypad(0)}
        {p.action(() => {})}
      </>
    );
  },
  SheetButton: (p: Props) => {
    seen.button = p;
    return null;
  },
}));
// The keys as cents typed whole: `type("4520")` is 45,20 €.
vi.mock("../objects/SheetKeypad", async () => {
  const { useState } = await import("react");
  return {
    SheetKeypad: (p: { onKey: (k: string) => void }) => {
      seen.key = p.onKey;
      return null;
    },
    useKeypadAmount: (filled: number | null) => {
      seen.filled = filled;
      const [cents, setCents] = useState(filled);
      return {
        text: cents === null ? "" : String(cents),
        cents,
        helper: null,
        press: (k: string) => setCents(Number(k)),
      };
    },
  };
});
vi.mock("../objects/AmountEntry", () => ({
  AmountEntry: (p: Props) => {
    seen.entry = p;
    return null;
  },
}));
vi.mock("../system/Switch", () => ({
  Switch: (p: Props) => {
    seen.sign = p;
    return null;
  },
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountSheet } = await import("./AmountSheet");

function sheet(start: Cents | null, sign?: "positive" | "any") {
  const done = vi.fn<(c: Cents) => void>();
  const el = (
    <AmountSheet
      title="Corriger le solde"
      label="Montant en euros"
      start={start}
      hint={() => null}
      button="Corriger le solde"
      sign={sign}
      onDone={done}
      onClose={() => {}}
    />
  );
  return { el, done };
}
const type = async (...keys: string[]) => {
  for (const k of keys) await live(() => seen.key?.(k));
};
const save = () => live(() => (seen.button?.onPress as () => void)?.());

beforeEach(() => {
  seen.sign = null;
  seen.button = null;
});

describe("Clôture's _Autre montant_: above 0 only", () => {
  it("no sign switch; 0 € is refused", async () => {
    const { el, done } = sheet(6800);
    const root = await mount(el);
    expect(seen.sign).toBeNull();
    await type("0");
    expect(seen.button?.disabled).toBe(true);
    await save();
    expect(done).not.toHaveBeenCalled();
    await root.unmount();
  });
});

describe("Point's _Non, corriger_: any bank balance", () => {
  it("an overdrawn account opens on its balance, switch on, and saves it below 0", async () => {
    const { el, done } = sheet(-4520, "any");
    const root = await mount(el);
    expect(seen.sign).toMatchObject({ label: "Solde négatif", checked: true });
    expect(seen.filled).toBe(4520);
    expect(seen.button?.disabled).toBe(false);
    await save();
    expect(done).toHaveBeenCalledWith(-4520);
    await root.unmount();
  });

  it("_Solde négatif_ turns a typed 45,20 into −45,20 €", async () => {
    const { el, done } = sheet(12000, "any");
    const root = await mount(el);
    expect(seen.sign?.checked).toBe(false);
    await type("4520");
    await live(() => (seen.sign?.onChange as (on: boolean) => void)?.(true));
    expect(seen.sheet?.dirty).toBe(true);
    await save();
    expect(done).toHaveBeenCalledWith(-4520);
    await root.unmount();
  });

  it("0 € is a balance", async () => {
    const { el, done } = sheet(3000, "any");
    const root = await mount(el);
    await type("0");
    expect(seen.button?.disabled).toBe(false);
    await save();
    expect(done).toHaveBeenCalledWith(0);
    await root.unmount();
  });
});
