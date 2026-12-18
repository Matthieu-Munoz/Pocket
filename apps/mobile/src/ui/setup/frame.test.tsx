import { router } from "expo-router";
import { expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, month } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { render } from "@/test/native-host";
import { buildPlanContext } from "../plan/plan-data";
import { haptic } from "../system/haptics";
import { type SetupContextValue, SetupProvider, useSetupNav } from "./frame";
import { SETUP_PHASE_STEPS } from "./steps";

vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("expo-router", () => ({
  router: { canDismiss: () => false, replace: vi.fn() },
}));
vi.mock("../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../system/BottomBar", () => ({ BottomBar: () => null }));
vi.mock("../system/Screen", () => ({ ScreenScrollView: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../theme", () => ({ useTheme: vi.fn() }));
vi.mock("./SetupProgress", () => ({ SetupProgress: () => null }));

let nav!: ReturnType<typeof useSetupNav>;
function Frame() {
  nav = useSetupNav();
  return null;
}

it("Commencer and Réessayer share one save and confirm only after success", async () => {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  const today = date("2026-12-10");
  const value: SetupContextValue = {
    data,
    today,
    rules: data.rules,
    current: month("2026-12"),
    ctx: {
      ...buildPlanContext({ ...data, setupDone: false }, today),
      rules: data.rules,
      accounts: data.accounts,
    },
    restart: false,
    skipped: [],
    help: "",
    step: "already",
    steps: SETUP_PHASE_STEPS,
  };
  render(
    <SetupProvider value={value}>
      <Frame />
    </SetupProvider>,
  );
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(true);
  await nav.advance("continue", save);
  expect(haptic).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  nav.errorBox.props.onRetry();
  await nav.advance("continue", save);
  expect(save).toHaveBeenCalledTimes(2);
  expect(haptic).toHaveBeenCalledExactlyOnceWith("confirm");
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/");
});
