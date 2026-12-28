import { router } from "expo-router";
import { expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, month } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import { buildPlanContext } from "../plan/plan-data";
import { haptic } from "../system/haptics";
import {
  type SetupContextValue,
  SetupProvider,
  StepButtons,
  stepTitleStyle,
  useSetupNav,
} from "./frame";

vi.mock(
  "react-native",
  async () => (await import("@/test/native-host")).reactNative,
);
vi.mock("expo-router", () => ({
  router: { canDismiss: () => false, replace: vi.fn(), setParams: vi.fn() },
}));
vi.mock("../plan/pocket-store", () => ({
  localApi: { setupPatch: async () => {} },
}));
const shown = vi.hoisted(() => ({
  message: null as string | null,
  press: () => {},
  disabled: false,
}));
vi.mock("../system/FormError", () => ({
  FormError: (p: { message: string | null }) => {
    shown.message = p.message;
    return null;
  },
}));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../system/BottomBar", () => ({ BottomBar: () => null }));
vi.mock("../system/Screen", () => ({ ScreenScrollView: () => null }));
vi.mock("../system/Button", () => ({
  Button: (p: { onPress: () => void; disabled?: boolean }) => {
    shown.press = p.onPress;
    shown.disabled = p.disabled ?? false;
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../theme", () => ({ useTheme: vi.fn() }));

let nav!: ReturnType<typeof useSetupNav>;
function Frame() {
  nav = useSetupNav();
  return null;
}

function valueAt(step: SetupContextValue["step"]): SetupContextValue {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  const today = date("2026-12-10");
  return {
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
    help: "",
    step,
  };
}

// SY-38: patterns § The save button.
it("Continuer stays enabled with something missing; a press says what", async () => {
  const go = vi.fn();
  const buttons = (missing: string | null) => (
    <SetupProvider value={valueAt("accounts")}>
      <StepButtons busy={false} missing={missing} onContinue={go} />
    </SetupProvider>
  );
  const tree = await mount(buttons("Ajouter un compte"));
  expect(shown.disabled).toBe(false);
  expect(shown.message).toBeNull();
  await live(() => shown.press());
  expect(shown.message).toBe("Ajouter un compte");
  expect(haptic).toHaveBeenCalledExactlyOnceWith("reject");
  expect(go).not.toHaveBeenCalled();
  await tree.rerender(buttons(null));
  expect(shown.message).toBeNull();
  await live(() => shown.press());
  expect(go).toHaveBeenCalledOnce();
  await tree.unmount();
  vi.mocked(haptic).mockClear();
});

it("Commencer and Réessayer share one save and confirm only after success", async () => {
  render(
    <SetupProvider value={valueAt("already")}>
      <Frame />
    </SetupProvider>,
  );
  const save = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(true);
  await nav.advance(save);
  // A refused save says so (motion round, M8); it never confirms.
  expect(vi.mocked(haptic).mock.calls).toEqual([["reject"]]);
  expect(router.replace).not.toHaveBeenCalled();
  nav.errorBox.props.onRetry();
  await nav.advance(save);
  expect(save).toHaveBeenCalledTimes(2);
  expect(vi.mocked(haptic).mock.calls).toEqual([["reject"], ["confirm"]]);
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/");
});

it("the next step opens in the same screen, which slides it in", async () => {
  vi.mocked(router.replace).mockClear();
  render(
    <SetupProvider value={valueAt("accounts")}>
      <Frame />
    </SetupProvider>,
  );
  await nav.advance();
  expect(router.setParams).toHaveBeenCalledExactlyOnceWith({ step: "lines" });
  expect(router.replace).not.toHaveBeenCalled();
});

it("a write that stays on the step says its failure, and Réessayer runs it again", async () => {
  vi.mocked(router.setParams).mockClear();
  vi.mocked(haptic).mockClear();
  render(
    <SetupProvider value={valueAt("lines")}>
      <Frame />
    </SetupProvider>,
  );
  const work = vi.fn().mockRejectedValueOnce(new Error("no"));
  await nav.attempt(work);
  expect(vi.mocked(haptic).mock.calls).toEqual([["reject"]]);
  nav.errorBox.props.onRetry();
  await Promise.resolve();
  expect(work).toHaveBeenCalledTimes(2);
  expect(router.setParams).not.toHaveBeenCalled();
});

// The locked prototype: 25/31, and 22/27 on a phone of 360 or less.
it("the title is headlineSmall's cut at the prototype's sizes", () => {
  const at = (width: number) => {
    const { fontFamily, fontSize, lineHeight } = stepTitleStyle(width);
    return [fontFamily, fontSize, lineHeight];
  };
  expect(at(412)).toEqual(["PocketDisplay-Round", 25, 31]);
  expect(at(361)).toEqual(["PocketDisplay-Round", 25, 31]);
  expect(at(360)).toEqual(["PocketDisplay-Round", 22, 27]);
  expect(at(320)).toEqual(["PocketDisplay-Round", 22, 27]);
});
