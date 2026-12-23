// A refused save goes to its field, whichever of the two places it is drawn
// in: _Groupe_ is in the lock's rows for an expense and under _Plus
// d’options_ for savings, one leaving as the other comes. With the real
// anchors, and refs that attach as React's do.
import type { MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, phone, reset } from "@/test/motion-host";
import { FieldAnchors, useFieldAnchors } from "./FieldAnchor";
import { LineFields } from "./LineFields";
import { emptyLineForm, type LineForm } from "./line-form";

const focused = vi.hoisted(() => [] as unknown[]);
vi.mock("react-native", async () => {
  const { useLayoutEffect } = await import("react");
  const { reactNative } = await import("@/test/motion-host");
  const Host = reactNative.View;
  return {
    ...reactNative,
    View: (props: Record<string, unknown>) => {
      const { ref } = props;
      useLayoutEffect(() => {
        if (typeof ref !== "function") return;
        ref({
          is: "wrapper",
          measureInWindow: (done: (x: number, y: number) => void) =>
            done(0, 300),
        });
        return () => ref(null);
      }, [ref]);
      return <Host {...props} />;
    },
    AccessibilityInfo: {
      ...reactNative.AccessibilityInfo,
      sendAccessibilityEvent: (view: unknown) => focused.push(view),
    },
  };
});
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/SelectField", async () => {
  const { useLayoutEffect } = await import("react");
  const { useFieldFocus } = await import("../system/field-focus");
  return {
    SelectField: (p: { label: string }) => {
      const control = useFieldFocus();
      useLayoutEffect(() => {
        control?.({ is: p.label } as never);
        return () => control?.(null);
      }, [control, p.label]);
      return null;
    },
  };
});
const nothing = vi.hoisted(() => () => null);
vi.mock("../system/RadioGroup", () => ({ RadioGroup: nothing }));
vi.mock("../system/TextField", () => ({ TextField: nothing }));
vi.mock("../system/AmountField", () => ({ AmountField: nothing }));
vi.mock("../system/FieldRow", () => ({ FieldRow: nothing }));
vi.mock("../system/Switch", () => ({ Switch: nothing }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("./LineIconField", () => ({ LineIconField: nothing }));
vi.mock("../system/FieldFrame", async () => ({
  InlineFields: (await import("react")).createContext(false),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const scrollTo = vi.fn();
const scroll = {
  current: {
    scrollTo,
    measureInWindow: (done: (x: number, y: number) => void) => done(0, 0),
  },
} as never;
let reveal: (name: string) => void;
function Anchored({ children }: { children: ReactNode }) {
  const anchors = useFieldAnchors(scroll);
  reveal = anchors.reveal;
  return <FieldAnchors registry={anchors.registry}>{children}</FieldAnchors>;
}
const form = (kind: LineForm["kind"]) => (
  <Anchored>
    <LineFields
      order="existing"
      form={{
        ...emptyLineForm({
          groupId: exampleIds.groups.logement,
          kind,
          startMonth: "2026-12" as MonthKey,
        }),
        name: "Loyer",
      }}
      update={() => {}}
      errors={{}}
      readOnly={false}
      groups={exampleWorld.groups}
      accounts={[]}
      pots={exampleWorld.pots.map((p) => ({ ...p, balance: 0 })) as never}
      current={"2026-12" as MonthKey}
      moreOpen
      onMoreOpen={() => {}}
      editor={{
        amount: null,
        day: null,
        more: null,
        groupLabel: (g) => g.name,
        placeholder: "",
      }}
    />
  </Anchored>
);
/** Everything drawn is laid out, so that what goes takes its time. */
const layOutAll = () =>
  live(() => {
    for (const { type, props } of [...drawn])
      if (type === "View" && typeof props.onLayout === "function")
        props.onLayout({ nativeEvent: { layout: { height: 56 } } });
  });
const later = () => live(() => vi.advanceTimersByTime(1000));
/** Where a refused save goes: scrolled to, then focused. */
const goes = async () => {
  focused.length = 0;
  scrollTo.mockClear();
  await live(() => reveal("groupId"));
  expect(scrollTo).toHaveBeenCalledTimes(1);
  return focused;
};

beforeEach(() => {
  vi.useFakeTimers();
  reset();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

it.each([
  ["to Épargne", "bill", "savings"],
  ["from Épargne", "savings", "bill"],
] as const)(
  "_Groupe_ is found once the genre has changed %s",
  async (_, from, to) => {
    const root = await mount(form(from));
    await layOutAll();
    expect(await goes()).toEqual([{ is: "Groupe" }]);
    await root.rerender(form(to));
    await layOutAll();
    await later();
    // Its select, which TalkBack can focus, not the wrapper around it.
    expect(await goes()).toEqual([{ is: "Groupe" }]);
    await root.unmount();
  },
);

it("and when the genre comes back before the first one has left", async () => {
  const root = await mount(form("bill"));
  await layOutAll();
  await root.rerender(form("savings"));
  await layOutAll();
  await root.rerender(form("bill"));
  await later();
  expect(await goes()).toEqual([{ is: "Groupe" }]);
  await root.unmount();
});
