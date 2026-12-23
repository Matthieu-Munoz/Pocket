// A form sheet's title (system-components § Bottom sheets): `space.6` from the
// start over fields; over prose (a typed confirmation's paragraphs at
// `space.4`), on the text's own edge, not 8dp in from it (ledger MF-1).
import { space } from "@pocket/tokens";
import { type ReactNode, useContext, useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { type SheetScroll, SheetScrollContext } from "./screen-scroll";

let header: { onClose: () => void } | null = null;
vi.mock("./SheetHeader", () => ({
  SheetHeader: (p: { onClose: () => void }) => {
    header = p;
    return null;
  },
  SHEET_END: 4,
  SHEET_SCRIM: 0.47,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
type NativeSheet = {
  onDismissRequest: () => void;
  properties: {
    shouldDismissOnBackPress: boolean;
    shouldDismissOnClickOutside: boolean;
  };
  sheetGesturesEnabled: boolean;
  children?: ReactNode;
};
let native: NativeSheet;
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return {
    ModalBottomSheet: (p: NativeSheet) => {
      native = p;
      return <Pass>{p.children}</Pass>;
    },
    RNHostView: Pass,
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let question: { onKeep: () => void } | null = null;
vi.mock("./ConfirmDialog", () => ({
  DiscardDialog: (p: { onKeep: () => void }) => {
    question = p;
    return null;
  },
}));
vi.mock("./PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children?: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("./Screen", () => ({
  useSheetKeyboard: () => ({
    keyboard: 0,
    ref: { current: null },
    onScroll: () => {},
  }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./Button", () => ({ Button: () => null }));

const { FormSheet } = await import("./FormSheet");

const sheet = (prose?: boolean) =>
  render(
    <FormSheet
      title="Supprimer ton compte ?"
      dirty={false}
      prose={prose}
      onClose={() => {}}
      action={() => null}
    >
      {null}
    </FormSheet>,
  ).text("Supprimer ton compte ?");

describe("a form sheet's title inset", () => {
  it("over fields: space.6 from the start", () => {
    expect(sheet().style.paddingHorizontal).toBe(space[6]);
  });

  it("over prose: on the paragraphs' edge, space.4", () => {
    expect(sheet(true).style.paddingHorizontal).toBe(space[4]);
  });
});

// A 40-character line name pushed its amount off the screen in _Prendre sur
// une autre ligne_, at 100 % (owner round 3, item 2).
describe("a form sheet's width", () => {
  it("is the sheet's, not its widest row's", () => {
    const tree = render(
      <FormSheet
        title="Prendre sur une autre ligne"
        dirty={false}
        onClose={() => {}}
        action={() => null}
      >
        {null}
      </FormSheet>,
    );
    expect(tree.nodes.some((n) => n.style.width === device.width)).toBe(true);
  });
});

// The sheet's object under its title (G-9): _Compte courant_ was the scroll
// area's first line, pulled up under the title by a negative margin, so the
// scroll area's edge cut its top half, at 100 % too.
describe("a form sheet's subtitle", () => {
  const tree = render(
    <FormSheet
      title="Corriger le solde"
      subtitle="Compte courant"
      dirty={false}
      onClose={() => {}}
      action={() => null}
    >
      {null}
    </FormSheet>,
  );
  const title = tree.text("Corriger le solde");
  const subtitle = tree.text("Compte courant");

  it("sits in the fixed header with the title, out of the scroll area", () => {
    const header = tree.commonParent(title, subtitle);
    expect(tree.parentOf(subtitle)).toBe(header);
    expect(
      tree.nodes.find((n) => n.props.keyboardShouldPersistTaps)?.parent,
    ).not.toBe(header.id);
    // Measured with the title, so the scroll area gives it its room.
    expect(header.props.onLayout).toBeTypeOf("function");
  });

  it("on the title's edge, space.1 under it, nothing pulled up", () => {
    expect(subtitle.style.paddingHorizontal).toBe(space[6]);
    expect(title.style.paddingBottom).toBe(space[1]);
    expect(subtitle.style.paddingBottom).toBe(space[4]);
    expect(subtitle.style.marginTop).toBeUndefined();
  });
});

it("opts into holding the native sheet until its write completes", () => {
  const close = vi.fn();
  const show = (saving?: boolean) =>
    render(
      <FormSheet
        title="Modifier"
        onClose={close}
        dirty={false}
        saving={saving}
        action={() => null}
      >
        {null}
      </FormSheet>,
    );
  show(true);
  expect(native.properties.shouldDismissOnBackPress).toBe(false);
  expect(native.properties.shouldDismissOnClickOutside).toBe(false);
  expect(native.sheetGesturesEnabled).toBe(false);
  native.onDismissRequest();
  expect(close).not.toHaveBeenCalled();
  show();
  expect(native.properties.shouldDismissOnBackPress).toBe(true);
  expect(native.properties.shouldDismissOnClickOutside).toBe(true);
  expect(native.sheetGesturesEnabled).toBe(true);
  native.onDismissRequest();
  expect(close).toHaveBeenCalledOnce();
});

let mounts = 0;
function Fields() {
  useEffect(() => {
    mounts++;
  }, []);
  return null;
}

// AF26: the sheet went in one frame when leaving it asked its question.
it("stays under the question; kept, only Android's back mounts it anew", async () => {
  const onClose = vi.fn();
  const root = await mount(
    <FormSheet
      title="Montant"
      cross
      dirty
      onClose={onClose}
      action={() => null}
    >
      <Fields />
    </FormSheet>,
  );
  await live(() => header?.onClose());
  expect(question).not.toBeNull();
  await live(() => question?.onKeep());
  expect(mounts).toBe(1);
  await live(() => native.onDismissRequest());
  expect(mounts).toBe(1);
  await live(() => question?.onKeep());
  expect(mounts).toBe(2);
  expect(onClose).not.toHaveBeenCalled();
  await root.unmount();
});

const scrolls: (SheetScroll | null)[] = [];
function Field() {
  scrolls.push(useContext(SheetScrollContext));
  return null;
}
it("gives its fields its own scroll: where it is, and how tall it may get", () => {
  const tree = render(
    <FormSheet
      title="Ligne"
      dirty={false}
      onClose={() => {}}
      action={() => null}
    >
      <Field />
    </FormSheet>,
  );
  const area = tree.nodes.find((n) => n.style.maxHeight !== undefined);
  const [scroll] = scrolls;
  expect(scroll?.most).toBe(area?.style.maxHeight);
  const onScroll = area?.props.onScroll as ((e: unknown) => void) | undefined;
  onScroll?.({ nativeEvent: { contentOffset: { y: 48 } } });
  expect(scroll?.offset.current).toBe(48);
});
