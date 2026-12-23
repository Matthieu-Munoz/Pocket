import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import type { ReactElement } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const at = vi.hoisted(() => ({
  back: vi.fn(),
  save: vi.fn(),
  close: () => {},
  submit: () => {},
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
const nothing = () => null;
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../system/FocusRing", () => ({
  FocusRing: nothing,
  useKeyboardFocus: nothing,
}));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/Pressable", () => ({ Pressable: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/TextField", () => ({ TextField: nothing }));
vi.mock("./IconGrid", () => ({ IconGrid: nothing }));
vi.mock("../system/FormSheet", () => ({
  SheetButton: nothing,
  FormSheet: (props: {
    onClose: () => void;
    dirty: boolean;
    saving?: boolean;
    action: (close: () => void) => ReactElement<{ onPress: () => void }>;
  }) => {
    at.close = props.onClose;
    at.dirty = props.dirty;
    at.saving = !!props.saving;
    at.submit = props.action(props.onClose).props.onPress;
    return null;
  },
}));
const { GroupSheetRoute } = await import("./GroupSheetRoute");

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
