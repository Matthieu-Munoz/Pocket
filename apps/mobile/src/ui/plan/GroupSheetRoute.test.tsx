import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import type { ReactElement, ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const at = vi.hoisted(() => ({
  back: vi.fn(),
  save: vi.fn(),
  close: () => {},
  submit: () => {},
  name: (_: string) => {},
  haptic: vi.fn(),
  dirty: false,
  saving: false,
}));
vi.mock("expo-router", () => ({
  router: { back: at.back, canGoBack: () => true },
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("./pocket-store", () => ({
  usePocketData: () => ({ data: exampleWorld }),
  localApi: { groupsPatch: at.save },
}));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: at.haptic }));
const nothing = () => null;
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../system/FocusRing", () => ({
  FocusRing: nothing,
  useKeyboardFocus: () => ({ focused: false, focusProps: {} }),
}));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/Pressable", () => ({ Pressable: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/TextField", () => ({
  TextField: (p: { onChangeText: typeof at.name }) => {
    at.name = p.onChangeText;
    return null;
  },
}));
vi.mock("./IconGrid", () => ({ IconGrid: nothing }));
vi.mock("../system/FormSheet", () => ({
  SheetButton: nothing,
  FormSheet: (props: {
    onClose: () => void;
    dirty: boolean;
    saving?: boolean;
    action: (close: () => void) => ReactElement<{ onPress: () => void }>;
    children: ReactNode;
  }) => {
    at.close = props.onClose;
    at.dirty = props.dirty;
    at.saving = !!props.saving;
    at.submit = props.action(props.onClose).props.onPress;
    return props.children;
  },
}));
const { GroupSheetRoute } = await import("./GroupSheetRoute");

beforeEach(() => {
  at.save.mockReset();
  at.haptic.mockReset();
});

it("a save confirms once it is written, a missing name or a refusal rejects, once each", async () => {
  const group = exampleWorld.groups[0];
  if (!group) throw new Error("Missing group");
  const root = await mount(<GroupSheetRoute id={group.id} />);
  await live(() => at.name(" "));
  await live(at.submit);
  expect(at.save).not.toHaveBeenCalled();
  expect(at.haptic.mock.calls).toEqual([["reject"]]);
  await live(() => at.name("Logis"));
  at.save.mockRejectedValueOnce(new Error("refused"));
  await live(at.submit);
  expect(at.haptic.mock.calls).toEqual([["reject"], ["reject"]]);
  at.save.mockResolvedValueOnce(undefined);
  await live(at.submit);
  expect(at.haptic.mock.calls.at(-1)).toEqual(["confirm"]);
  expect(at.haptic).toHaveBeenCalledTimes(3);
  await root.unmount();
  at.back.mockReset();
});

it("a group Save finishing after sheet dismissal does not pop Plan", async () => {
  let finish!: () => void;
  const wait = new Promise<void>((resolve) => {
    finish = resolve;
  });
  at.save.mockReturnValueOnce(wait);
  const group = exampleWorld.groups[0];
  if (!group) throw new Error("Missing group");
  const root = await mount(<GroupSheetRoute id={group.id} />);
  await live(at.submit);
  expect(at.save).toHaveBeenCalledOnce();
  expect(at.dirty).toBe(false);
  expect(at.saving).toBe(true);
  await live(at.close);
  expect(at.back).toHaveBeenCalledOnce();
  await root.unmount();
  await live(finish);
  expect(at.back).toHaveBeenCalledOnce();
});
