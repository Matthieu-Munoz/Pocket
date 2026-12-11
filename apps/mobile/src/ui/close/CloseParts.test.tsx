// The close's kind headers at large font sizes (10-accessibility § Text size
// and zoom: rows reflow from 130 %, nothing truncated). At 200 % on a 360dp
// screen the title had `flex: 1` (a zero basis) in a wrapping row, so the
// figures never wrapped: the title shrank beside _390,70 € sur 475 €_ until
// Android broke the word (_Dép/ense/s co/uran/tes_, _Revenus_ one letter a
// line; gaps after round 2). From 130 % (`stacksAt`, as Plan's summary) the
// figures go under the title, which has the row's width; below, the title
// takes its own width and the figures wrap under it when they don't fit.

import type { Id, LineKind } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import type { CloseLinesView } from "./close-model";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () => ({
  ReduceMotion: { Never: "never" },
  withSpring: (value: unknown) => value,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/RadioGroup", () => ({ RadioGroup: () => null }));
vi.mock("../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../home/Overspend", () => ({ OverTag: () => null }));

const { LinesContent } = await import("./CloseParts");

const section = (
  kind: LineKind,
  title: string,
  real: string,
  planned: string,
  rows: CloseLinesView["sections"][number]["rows"] = [],
) => ({
  kind,
  title,
  real,
  planned,
  spoken: `${title}, ${real} sur ${planned}`,
  rows,
});

const view: CloseLinesView = {
  range: "5 nov. → 4 déc.",
  sections: [
    section("income", "Revenus", "2 580,00 €", "2 580 €"),
    section("spending", "Dépenses courantes", "390,70 €", "475 €", [
      {
        lineId: "01939a00-0000-7000-8000-000000000301" as Id,
        name: "Courses",
        group: null,
        real: "141,30 €",
        planned: "prévu 150 €",
        plannedAmount: "150 €",
        difference: "8,70 € de moins que prévu",
        overTag: null,
        over: false,
        carry: false,
        collapsed: false,
        spoken: "Courses",
      },
    ]),
  ],
  unplanned: { real: "512,05 €", count: "6 dépenses", spoken: "Hors plan" },
  hidden: 0,
  note: null,
};

const show = () =>
  render(
    <LinesContent
      view={view}
      expanded={false}
      onExpand={() => {}}
      onLine={(_: Id) => {}}
      onUnplanned={() => {}}
    />,
  );

describe.each([1, Math.fround(1.15)])("a kind header at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("puts the title and its figures on one row; the title keeps its own width, so the figures wrap rather than squeeze it", () => {
    const tree = show();
    for (const title of ["Revenus", "Dépenses courantes"]) {
      const label = tree.text(title);
      const header = tree.parentOf(label);
      expect(header.style.flexDirection).toBe("row");
      expect(header.style.flexWrap).toBe("wrap");
      // `flex: 1` is a zero basis: the row never wraps, the word breaks.
      expect(label.style.flexBasis).not.toBe(0);
      expect(label.style.flex).toBeUndefined();
    }
  });
});

describe.each([Math.fround(1.3), 2])("a kind header at %s", (scale) => {
  beforeEach(() => {
    device.fontScale = scale;
  });

  it("puts the figures under the title, the title the row's width", () => {
    const tree = show();
    for (const [title, real] of [
      ["Revenus", "2 580,00 €"],
      ["Dépenses courantes", "390,70 €"],
    ] as const) {
      const label = tree.text(title);
      const header = tree.parentOf(label);
      expect(header.style.flexDirection).toBe("column");
      expect(header.style.alignItems).toBe("flex-start");
      expect(label.style.flex).toBeUndefined();
      expect(label.props.numberOfLines).toBeUndefined();
      const figures = tree.parentOf(tree.text(real));
      expect(tree.parentOf(figures).id).toBe(header.id);
    }
  });

  it("puts a line's and Hors plan's real amount under the name", () => {
    const tree = show();
    for (const [name, real] of [
      ["Courses", "141,30 €"],
      ["Hors plan", "512,05 €"],
    ] as const) {
      const top = tree.parentOf(tree.text(name));
      expect(top.style.flexDirection).toBe("column");
      expect(tree.parentOf(tree.text(real)).id).toBe(top.id);
    }
  });
});
