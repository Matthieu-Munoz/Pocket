// Home's check-in banner dates from the corrected clock (R4): a phone set to
// 2030 shows the banner the relay's week asks for, not 2030's.
import { afterEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";

const app = vi.hoisted(() => ({ change: (_state: string) => {} }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    AppState: {
      addEventListener: (_event: string, fn: typeof app.change) => {
        app.change = fn;
        return { remove() {} };
      },
    },
  })),
);

const { setClockOffset, deviceToday } = await import("@/data/today");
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

let day = "";
function Day() {
  day = deviceToday(useMinuteClock());
  return null;
}

it("Home ticks at Paris midnight and catches up immediately on resume without a write", async () => {
  vi.useFakeTimers({
    now: new Date("2026-12-10T22:59:59Z"),
    toFake: ["Date", "setTimeout", "clearTimeout"],
  });
  const root = await mount(<Day />);
  try {
    expect(day).toBe("2026-12-10");
    await live(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(day).toBe("2026-12-11");
    vi.setSystemTime(new Date("2026-12-11T23:00:02Z"));
    await live(() => app.change("active"));
    expect(day).toBe("2026-12-12");
  } finally {
    await root.unmount();
    vi.useRealTimers();
  }
});
