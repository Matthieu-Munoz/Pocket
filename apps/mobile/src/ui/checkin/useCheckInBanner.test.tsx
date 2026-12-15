// Home's check-in banner dates from the corrected clock (R4): a phone set to
// 2030 shows the banner the relay's week asks for, not 2030's.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);

const { setClockOffset } = await import("@/data/today");
const { useMinuteClock } = await import("./useCheckInBanner");
const { Text } = await import("@/test/native-host");

function Clock() {
  return <Text>{useMinuteClock().toISOString()}</Text>;
}

describe("useMinuteClock", () => {
  afterEach(() => {
    setClockOffset(() => 0);
    vi.useRealTimers();
  });

  it("starts on the corrected clock, not the phone's", () => {
    vi.useFakeTimers({ now: new Date("2030-06-01T12:00:00.000Z") });
    setClockOffset(
      () =>
        Date.parse("2026-12-10T12:00:00.000Z") -
        Date.parse("2030-06-01T12:00:00.000Z"),
    );
    const [text] = render(<Clock />).nodes.filter((n) => n.type === "Text");
    expect(text?.text).toBe("2026-12-10T12:00:00.000Z");
  });
});
