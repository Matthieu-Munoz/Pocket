// Test only, with `@/test/motion-host`: gives a size to all that listens for
// one. Unmeasured, a `Reveal` has no height to close from and drops its
// content at once; a phone keeps it for the 150 ms of the exit. A test that
// something is gone at once proves nothing without this.
import { live } from "@/test/live-render";
import { drawn } from "@/test/motion-host";

export async function layOutAll() {
  const nativeEvent = { layout: { x: 0, y: 0, width: 320, height: 240 } };
  const listening = drawn.flatMap(({ props }) =>
    typeof props.onLayout === "function"
      ? [props.onLayout as (e: unknown) => void]
      : [],
  );
  if (listening.length === 0) throw new Error("nothing listens for its size");
  await live(() => {
    for (const onLayout of listening) onLayout({ nativeEvent });
  });
}
