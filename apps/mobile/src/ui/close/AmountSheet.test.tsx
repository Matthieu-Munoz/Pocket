// The one amount a close or a Point sheet asks for. Clôture's _Autre montant_
// takes a positive amount only; Point's _Non, corriger_ takes any bank
// balance, 0 € or below zero with Comptes' _Changer de signe_ key (D15),
// under _Dans Pocket : [montant]_, shown and spoken.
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
  note: null as Props | null,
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
    // The _Changer de signe_ key, when the amount takes a sign.
    seen.sign = p.onSign ? p : null;
    return null;
  },
}));
vi.mock("../pocket/MoneyInText", () => ({
  MoneyInText: (p: Props) => {
    seen.note = p;
    return null;
  },
}));

vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AmountSheet } = await import("./AmountSheet");

function sheet(
  start: Cents | null,
  sign?: "positive" | "any",
  note?: { text: string; spoken: string },
) {
  const done = vi.fn<(c: Cents) => void>();
  const el = (
    <AmountSheet
      note={note}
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
  seen.note = null;
});

describe("Clôture's _Autre montant_: above 0 only", () => {
  it("no sign switch; 0 € is refused", async () => {
    const { el, done } = sheet(6800);
    const root = await mount(el);
    expect(seen.sign).toBeNull();
    expect(seen.note).toBeNull();
    await type("0");
    expect(seen.button?.disabled).toBe(true);
    await save();
    expect(done).not.toHaveBeenCalled();
    await root.unmount();
  });
});

describe("what else a sheet takes (HZ-53: the date and the account)", () => {
  it("is under the amount, and counts as a change of its own", async () => {
    const more = (changed: boolean) => (
      <AmountSheet
        title="Montant payé, Électricité"
        label="Montant en euros"
        start={6800}
        hint={() => null}
        button="Valider"
        more={changed ? "changed" : "as is"}
        moreChanged={changed}
        onDone={() => {}}
        onClose={() => {}}
      />
    );
    const root = await mount(more(false));
    expect(seen.sheet?.dirty).toBe(false);
    await root.rerender(more(true));
    expect(seen.sheet?.dirty).toBe(true);
    await root.unmount();
  });
});

describe("Point's _Non, corriger_: any bank balance, signed as on Comptes (D15)", () => {
  const signKey = () => live(() => (seen.sign?.onSign as () => void)?.());

  it("an overdrawn account opens on its balance, the minus shown, and saves it below 0", async () => {
    const { el, done } = sheet(-4520, "any");
    const root = await mount(el);
    expect(seen.entry).toMatchObject({ negative: true });
    expect(seen.filled).toBe(4520);
    expect(seen.button?.disabled).toBe(false);
    await save();
    expect(done).toHaveBeenCalledWith(-4520);
    await root.unmount();
  });

  it("_Changer de signe_ turns a typed 45,20 into −45,20 €, and back", async () => {
    const { el, done } = sheet(12000, "any");
    const root = await mount(el);
    expect(seen.entry?.negative).toBe(false);
    await type("4520");
    await signKey();
    expect(seen.entry?.negative).toBe(true);
    expect(seen.sheet?.dirty).toBe(true);
    await signKey();
    expect(seen.entry?.negative).toBe(false);
    await signKey();
    await save();
    expect(done).toHaveBeenCalledWith(-4520);
    await root.unmount();
  });

  it("shows and speaks _Dans Pocket : [montant]_ above the amount, as on web", async () => {
    const { el } = sheet(-4520, "any", {
      text: "Dans Pocket\u00a0: −45,20\u00a0€",
      spoken: "Dans Pocket\u00a0: moins 45 euros 20",
    });
    const root = await mount(el);
    expect(seen.note).toMatchObject({
      children: "Dans Pocket\u00a0: −45,20\u00a0€",
      accessibilityLabel: "Dans Pocket\u00a0: moins 45 euros 20",
    });
    await root.unmount();
  });

  it("0 € is a balance, never −0", async () => {
    const { el, done } = sheet(3000, "any");
    const root = await mount(el);
    await type("0");
    await signKey();
    expect(seen.button?.disabled).toBe(false);
    await save();
    expect(done).toHaveBeenCalledWith(0);
    expect(Object.is(done.mock.calls[0]?.[0], -0)).toBe(false);
    await root.unmount();
  });
});
