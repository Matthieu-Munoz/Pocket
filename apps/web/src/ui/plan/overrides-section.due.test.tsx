import type { IsoDate, Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { OverridesSection, overrideSheetMonths } from "./overrides-section";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));

const DEC = "2026-12" as MonthKey;
const today = "2026-12-10" as IsoDate;
const closed = exampleWorld.closes.map((c) => c.month);
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;

const section = (line: Line) =>
  renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <OverridesSection
          line={line}
          overrides={[]}
          month={DEC}
          current={DEC}
          closedMonths={closed}
          today={today}
          rules={exampleWorld.rules}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );

// The engine plans 0 where the line doesn't occur *or* after the budget month
// it was archived in (`plannedIn`): an override there changes nothing, so the
// sheet offers neither.
describe("the sheet's months: only those the line is planned in", () => {
  it("Loyer archived on 5 décembre 2026: janvier 2027 is not offered", () => {
    const archived: Line = {
      ...loyer,
      archivedAt: "2026-12-05T10:00:00.000Z",
    } as Line;
    const { months, opensOn } = overrideSheetMonths(
      archived,
      today,
      exampleWorld,
      closed,
      DEC,
    ) ?? { months: [], opensOn: null };
    expect(opensOn).toBe(DEC);
    expect(months).toEqual([DEC]);
    expect(months).not.toContain("2027-01");
  });

  it("a line planned in none of the open months has no sheet months", () => {
    const once: Line = {
      ...loyer,
      frequency: "once",
      anchorMonth: "2028-02",
    } as Line;
    expect(
      overrideSheetMonths(once, today, exampleWorld, closed, DEC),
    ).toBeNull();
  });

  it("Changer pour un mois is offered for Loyer", () => {
    expect(section(loyer)).toContain("Changer pour un mois");
  });

  it("a once line anchored février 2028, shown in décembre: no Changer pour un mois", () => {
    const once: Line = {
      ...loyer,
      frequency: "once",
      anchorMonth: "2028-02",
    } as Line;
    const html = section(once);
    expect(html).toContain("Montants différents");
    expect(html).not.toContain("Changer pour un mois");
  });
});

it("the second custom payment stays editable in March if February closed before the calendar and split merged", () => {
  const feb = "2028-02" as MonthKey;
  const line = {
    ...loyer,
    startMonth: feb,
    endMonth: "2028-05",
    dueDay: 3,
    amount: 10000,
    instalmentCount: 4,
    instalmentTotal: 60000,
  } as Line;
  const html = renderToStaticMarkup(
    <WithLocalStore>
      <SnackbarProvider>
        <OverridesSection
          line={line}
          overrides={[
            {
              id: line.id,
              lineId: line.id,
              month: feb,
              amount: 30000,
              instalmentIndex: 1,
              createdAt: line.createdAt,
              updatedAt: line.updatedAt,
            },
          ]}
          month={"2028-03" as MonthKey}
          current={feb}
          closedMonths={[feb]}
          today={"2028-03-11" as IsoDate}
          rules={[{ fromMonth: feb, startDay: 1 }]}
        />
      </SnackbarProvider>
    </WithLocalStore>,
  );
  expect.soft(html).toContain("Mars");
  expect.soft(html).toContain("300");
  expect.soft(html).toContain("Supprimer");
  expect(html).not.toContain("Clôturé");
});
