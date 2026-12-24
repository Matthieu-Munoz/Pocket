// A press that ends elsewhere isn't one (AN-09): a finger that crossed a
// slip had opened its sheet when its moves came late, all at the release.
import { afterEach, expect, it, vi } from "vitest";
import { fingerOn } from "@/test/finger";
import { mount } from "@/test/live-render";
import { useStillPress } from "./still-press";

let props: Record<string, unknown> = {};
function Slip({ act }: { act: () => void }) {
  props = useStillPress(act);
  return null;
}
afterEach(() => vi.useRealTimers());

it("acts only when the finger lifts where it came down", async () => {
  vi.useFakeTimers();
  const act = vi.fn();
  const root = await mount(<Slip act={act} />);
  const finger = fingerOn(() => props);
  finger.down();
  finger.move(80, 0);
  finger.up();
  finger.down();
  finger.move(-9, 0);
  finger.up();
  expect(act).not.toHaveBeenCalled();
  finger.down();
  finger.move(5, 5);
  finger.up();
  expect(act).toHaveBeenCalledOnce();
  // Crossed, then TalkBack's press or a key's, which has no place.
  finger.down();
  finger.move(80, 0);
  finger.up();
  (props.onPress as (e: unknown) => void)({ nativeEvent: {} });
  expect(act).toHaveBeenCalledTimes(2);
  await root.unmount();
});
