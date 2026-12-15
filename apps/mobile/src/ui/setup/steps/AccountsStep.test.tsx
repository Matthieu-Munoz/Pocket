// Setup step 2's account rows under TalkBack (MP-A3, the emulator walk):
// the name, its meta and its balance read as one stop, then the row's
// _Modifier le solde de …_ button; the amount was a stop of its own.
import { spokenMoney } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { render } from "@/test/native-host";

const setup = vi.hoisted(() => ({ data: null as unknown }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("../../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../frame", async () => {
  const { View } = await import("@/test/native-host");
  return {
    useSetup: () => ({
      data: setup.data,
      today: "2026-12-10",
      current: "2026-12",
    }),
    useSetupNav: () => ({ busy: false, advance: () => {}, errorBox: null }),
    StepLayout: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
    StepButtons: () => null,
  };
});
vi.mock("../../plan/FormSheet", () => ({
  FormSheet: () => null,
  SheetButton: () => null,
}));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../../plan/FormError", () => ({ FormError: () => null }));
vi.mock("../../system/Icon", () => ({ Icon: () => null }));
vi.mock("../../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../../system/Chip", () => ({ Chip: () => null }));
vi.mock("../../system/AmountField", () => ({ AmountField: () => null }));
vi.mock("../../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../../system/Switch", () => ({ Switch: () => null }));
vi.mock("../../system/TextField", () => ({ TextField: () => null }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AccountsStep } = await import("./AccountsStep");

describe("setup step 2's account rows (MP-A3)", () => {
  it("read as one stop: name, meta, balance", () => {
    const b = bootstrapFixture();
    setup.data = applyQueue(b, emptyQueue());
    const tree = render(<AccountsStep />);
    const account = b.accounts.find((a) => a.kind === "current");
    if (!account) throw new Error("no current account");
    const name = tree.text(account.name);
    // Its nearest accessible ancestor is the row's group.
    let at = tree.parentOf(name);
    while (at.props.accessible !== true) at = tree.parentOf(at);
    const label = at.props.accessibilityLabel as string;
    expect(label.startsWith(`${account.name}, `)).toBe(true);
    expect(label.endsWith(spokenMoney(account.balance))).toBe(true);
  });
});
