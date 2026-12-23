// The anchors of a form whose fields replace each other: while one leaves and
// another of the same name comes in, both are mounted, and the last to go
// must not take the other's anchor with it.
import { useContext } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, reset } from "@/test/motion-host";
import { FieldFocus } from "../system/field-focus";
import { FieldAnchor, FieldAnchors, useFieldAnchors } from "./FieldAnchor";

const focused = vi.hoisted(() => [] as unknown[]);
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/motion-host");
  return {
    ...reactNative,
    AccessibilityInfo: {
      ...reactNative.AccessibilityInfo,
      sendAccessibilityEvent: (view: unknown) => focused.push(view),
    },
  };
});

const at = (top: number) => ({
  measureInWindow: (done: (x: number, y: number) => void) => done(0, top),
});
type Ref = (view: unknown) => void;
const controls: Ref[] = [];
function Control() {
  controls.push(useContext(FieldFocus) as Ref);
  return null;
}
const scrollTo = vi.fn();
const scroll = { current: { ...at(0), scrollTo } } as never;
let reveal: (name: string) => void;
function Form() {
  const anchors = useFieldAnchors(scroll);
  reveal = anchors.reveal;
  return (
    <FieldAnchors registry={anchors.registry}>
      {["leaving", "coming"].map((key) => (
        <FieldAnchor key={key} name="month">
          <Control />
        </FieldAnchor>
      ))}
    </FieldAnchors>
  );
}
/** Each anchor's view ref, in the order drawn. */
const views = () =>
  drawn.filter((d) => d.type === "View").map((d) => d.props.ref as Ref);

beforeEach(() => {
  reset();
  focused.length = 0;
  controls.length = 0;
  scrollTo.mockClear();
});

it("a field that leaves keeps its hands off the one that replaced it", async () => {
  const root = await mount(<Form />);
  const [leaving, coming] = views();
  const [old, next] = controls;
  const input = { is: "the new input" };
  leaving?.(at(100));
  old?.({ is: "the old input" });
  coming?.(at(300));
  next?.(input);
  leaving?.(null);
  old?.(null);
  await live(() => reveal("month"));
  // Under the top by `space.4`, on the new field's own control.
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ y: 284, animated: true });
  expect(focused).toEqual([input]);
  await root.unmount();
});

it("a field that goes with nothing in its place has no anchor left", async () => {
  const root = await mount(<Form />);
  const [only] = views();
  only?.(at(100));
  only?.(null);
  await live(() => reveal("month"));
  expect(scrollTo).not.toHaveBeenCalled();
  await root.unmount();
});

it("a redraw doesn't register it again over its replacement", async () => {
  const root = await mount(<Form />);
  const before = views();
  drawn.length = 0;
  await root.rerender(<Form />);
  expect(views()).toEqual(before);
  await root.unmount();
});
