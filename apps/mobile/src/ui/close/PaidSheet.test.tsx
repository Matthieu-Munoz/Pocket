// _Autre montant_ of a bill (HZ-53): the day and the account behind one row,
// open by itself for a day of another budget month, and sent with the amount.
import type { Id, MonthStartRule } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { bootstrapFixture, date, month } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { drawn } from "../objects/testing";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  sheet: null as Props | null,
  day: null as Props | null,
  account: null as Props | null,
}));
vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("../system/Reveal", () => ({
  Reveal: (p: { open: boolean; children: ReactNode }) =>
    p.open ? p.children : null,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return { RingPressable: (p: Props) => <RN.Pressable {...p} /> };
});
vi.mock("../system/DateField", () => ({
  DateField: (p: Props) => {
    seen.day = p;
    return null;
  },
}));
vi.mock("../system/SelectField", () => ({
  SelectField: (p: Props) => {
    seen.account = p;
    return null;
  },
}));
vi.mock("./AmountSheet", () => ({
  AmountSheet: (p: Props & { more: ReactNode }) => {
    seen.sheet = p;
    return p.more;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const { PaidSheet } = await import("./PaidSheet");

const DATA = bootstrapFixture();
const accounts = DATA.accounts.filter(
  (a) => a.archivedAt === null && a.kind !== "loan",
);
const [from, other] = accounts;
if (!from || !other) throw new Error("needs two accounts");
const onPaid = vi.fn();
const sheet = (day = "2026-11-10") => (
  <PaidSheet
    name="Électricité"
    month={month("2026-11")}
    planned={6800}
    start={6800}
    date={date(day)}
    accountId={from.id as Id}
    today={date("2026-12-10")}
    rules={DATA.rules as MonthStartRule[]}
    accounts={accounts}
    onPaid={onPaid}
    onClose={() => {}}
  />
);
const row = () => drawn.findLast((d) => d.props.testID === "paid-details");
beforeEach(() => {
  seen.sheet = seen.day = seen.account = null;
  drawn.length = 0;
  onPaid.mockClear();
});

it("says what the row holds, opens it, and sends the day and the account", async () => {
  const root = await mount(sheet());
  expect(row()?.props.accessibilityLabel).toMatch(/^Date et compte, /);
  expect(String(row()?.props.accessibilityLabel)).toContain(from.name);
  expect(seen.day).toBeNull();
  expect(seen.sheet?.moreChanged).toBe(false);
  await live(() => (row()?.props.onPress as () => void)?.());
  expect(seen.day).toMatchObject({ value: "2026-11-10", max: "2026-12-10" });
  await live(() => (seen.day?.onChange as (d: string) => void)?.("2026-11-12"));
  await live(() => (seen.account?.onChange as (id: Id) => void)?.(other.id));
  expect(seen.sheet?.moreChanged).toBe(true);
  await live(() => (seen.sheet?.onDone as (c: number) => void)?.(7120));
  expect(onPaid).toHaveBeenCalledWith({
    amount: 7120,
    date: "2026-11-12",
    accountId: other.id,
  });
  await root.unmount();
});

it("a day of another month keeps the bill in its own, and says it", async () => {
  const root = await mount(sheet());
  await live(() => (row()?.props.onPress as () => void)?.());
  expect(seen.day?.supportingText).toBeUndefined();
  await live(() => (seen.day?.onChange as (d: string) => void)?.("2026-12-08"));
  expect(seen.day?.supportingText).toMatch(/^Compte pour /);
  await root.unmount();
});

it("a day of another month opens Date et compte by itself", async () => {
  const root = await mount(sheet("2026-12-08"));
  expect(seen.day?.supportingText).toMatch(/^Compte pour /);
  await root.unmount();
});
