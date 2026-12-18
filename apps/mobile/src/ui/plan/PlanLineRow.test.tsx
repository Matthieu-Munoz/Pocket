// Plan's line row in its audit-round shapes (plan.md § Android layout notes,
// § Accessibility; pocket-components § Group header): a one-line group is one
// row with the group's name, its line named first in the meta when the names
// differ, the group first in the spoken label (P4); a yearly line not due
// this month shows its yearly amount and its month in pencil, _29,99 € · en
// mars_, and says when it falls (S3). The strings are the shared functions',
// as on the web.

import {
  type Group,
  type IsoDate,
  type Line,
  type MonthKey,
  type PlannedLine,
  planFor,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";
import { buildPlanContext } from "./plan-data";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../pocket/MoneyText", async () => {
  const { Text } = await import("@/test/native-host");
  const { formatMoney } = await import("@pocket/shared");
  return {
    MoneyText: ({ cents }: { cents: number }) => (
      <Text testID="money">
        {formatMoney(cents, { centsMode: "hideZero" })}
      </Text>
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PlanLineRow } = await import("./PlanLineRow");

const DEC = "2026-12" as MonthKey;
const options = { month: DEC, current: DEC };
const group = (id: string) => W.groups.find((g) => g.id === id) as Group;
const line = (id: string) => W.lines.find((l) => l.id === id) as Line;
const ctx = buildPlanContext(
  {
    rules: W.rules,
    groups: W.groups,
    lines: W.lines,
    overrides: W.overrides,
    setupDone: true,
  },
  "2026-12-10" as IsoDate,
);
const plannedOf = (id: string) =>
  planFor(DEC, ctx).find((p) => p.line.id === id) as PlannedLine;

describe("Plan's line row", () => {
  beforeEach(() => {
    device.fontScale = 1;
  });

  it("stands for a one-line group: the group's name, its line first in the meta (P4)", () => {
    const tree = render(
      <PlanLineRow
        planned={plannedOf(X.lines.coiffeur)}
        group={group(X.groups.sante)}
        options={options}
        row={{ groupName: "Santé" }}
        divider={false}
        onPress={() => {}}
        onLongPress={() => {}}
      />,
    );
    tree.text("Santé");
    expect(
      tree.nodes.some(
        (n) =>
          n.type === "Text" && n.text.startsWith("Coiffeur, tous les mois"),
      ),
    ).toBe(true);
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.props.accessibilityLabel).toBe(
      "Santé, Coiffeur, 25 euros prévus, tous les mois.",
    );
    expect(row?.props.onLongPress).toBeTypeOf("function");
  });

  it("shows a yearly line not due this month with its amount and month, in pencil (S3)", () => {
    const stockage = line(X.lines.stockageEnLigne);
    const planned: PlannedLine = {
      line: stockage,
      month: DEC,
      planned: 2999,
      override: null,
      carried: 0,
      dueDate: null,
    };
    const tree = render(
      <PlanLineRow
        planned={planned}
        group={group(X.groups.abonnements)}
        options={options}
        row={{ notDue: { dueMonth: "2027-03" as MonthKey } }}
        divider={false}
        onPress={() => {}}
      />,
    );
    const amount = tree.text("29,99 €");
    const month = tree.text(" · en mars");
    expect(tree.parentOf(amount).id).toBe(tree.parentOf(month).id);
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.props.accessibilityLabel).toBe(
      "Stockage en ligne, 29 euros 99 prévus en mars, pas ce mois-ci.",
    );
  });

  it("shows a first month's line from before its start in pencil (owner round 4)", () => {
    const tree = render(
      <PlanLineRow
        planned={plannedOf(X.lines.loyer)}
        group={group(X.groups.logement)}
        options={options}
        ignored
        divider={false}
        onPress={() => {}}
      />,
    );
    const amount = tree.text("780\u00a0€");
    const before = tree.text(" · avant Pocket");
    expect(tree.parentOf(amount).id).toBe(tree.parentOf(before).id);
    const row = tree.nodes.find((n) => n.type === "Pressable");
    expect(row?.props.accessibilityLabel).toBe(
      "Loyer, 780 euros prévus, tous les mois, prélevé le 5, avant Pocket.",
    );
    // Nothing to confirm or log: neither _à valider_ nor its icon.
    tree.text("Tous les mois, prélevé le 5");
  });
});
