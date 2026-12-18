// _Mois à venir : seulement le plan._ starts on the month title's 16 dp
// inset: alone on a screen's edge it pads itself, inside a column that
// already pads 16 (Plan's) it doesn't pad again (the verifier saw 32 dp).
import { space } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { MonthNote } = await import("./MonthNote");
const NOTE = "Mois à venir : seulement le plan.";

describe("MonthNote", () => {
  it("pads itself to the title's inset on the screen's edge", () => {
    const tree = render(<MonthNote note={NOTE} />);
    expect(tree.text(NOTE).style.paddingHorizontal).toBe(space[4]);
  });

  it("adds nothing inside a column already inset", () => {
    const tree = render(<MonthNote note={NOTE} inset={false} />);
    expect(tree.text(NOTE).style.paddingHorizontal ?? 0).toBe(0);
    expect(tree.text(NOTE).style.paddingBottom).toBe(space[2]);
  });
});
