// _Valider_'s sheet: the date and the account stay shown once they have been.
import type { IsoDate } from "@pocket/shared";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { worldStore } from "../home/test-store";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  date: null as Props | null,
  folded: false,
}));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return reactNative;
});
vi.mock("../add/PotAvatar", () => ({ PotAvatar: () => null }));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: { children: ReactNode }) => p.children,
  SheetButton: () => null,
}));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: (cents: number) => ({ text: "", cents, helper: null }),
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: () => null }));
vi.mock("../system/DateField", () => ({
  DateField: (p: Props) => {
    seen.date = p;
    return null;
  },
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", () => ({
  RingPressable: () => {
    seen.folded = true;
    return null;
  },
}));
vi.mock("../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ValidateSheet } = await import("./ValidateSheet");
const { homeContext, upcomingRowFor } = await import("../home/home-model");
const { localDataOf } = await import("../home/local-data");
const { homeBundle } = await import("@pocket/shared");

it("a date back in the bill's own month leaves the two fields shown", async () => {
  const today = "2026-12-10" as IsoDate;
  const { store } = await worldStore(today);
  const data = localDataOf(store.state, today, `${today}T10:00:00.000Z`);
  const ctx = homeContext(data, today);
  const home = homeBundle(store.state, { today });
  if (home.kind !== "month") throw new Error("no month");
  const item = home.summary.due.find((d) => d.dueDate === today);
  const row = item && upcomingRowFor(item, ctx);
  if (!row) throw new Error("nothing due today");
  const root = await mount(
    <ValidateSheet
      row={row}
      ctx={ctx}
      accounts={data.accounts}
      pots={new Map() as never}
      onClose={() => {}}
      onValidate={async () => {}}
    />,
  );
  expect(seen.folded).toBe(true);
  expect(seen.date).toBeNull();
  await root.unmount();

  // A bill of November's, dated today: the fields are there from the start.
  const root2 = await mount(
    <ValidateSheet
      row={{ ...row, item: { ...row.item, month: "2026-11" as never } }}
      ctx={ctx}
      accounts={data.accounts}
      pots={new Map() as never}
      onClose={() => {}}
      onValidate={async () => {}}
    />,
  );
  const shown = () => seen.date as Props;
  expect(shown().supportingText).toBe("Compte pour novembre");
  seen.folded = false;
  await live(() => (shown().onChange as (d: string) => void)("2026-11-20"));
  expect(shown()).toMatchObject({
    value: "2026-11-20",
    supportingText: undefined,
  });
  expect(seen.folded).toBe(false);
  await root2.unmount();
});
