// The month's rows under Home's hero (home.md § Android layout): _Dépenses
// courantes_, closed by _Hors plan_ (it is spending too, and it counts in the
// hero: audit M3), then _À venir ce mois-ci_.
import { HOME_COPY, type Id, type MonthKey } from "@pocket/shared";
import { router } from "expo-router";
import type { ReactElement } from "react";
import {
  LineRow,
  SectionTitle,
  UnplannedRow,
  UpcomingRow,
} from "../pocket/BudgetRows";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import type { HomeModel, HomeUpcomingRow } from "./home-model";

export type MonthRowsActions = {
  /** `month`: the one the line's figures are for. */
  onLine: (id: Id, month: MonthKey) => void;
  /** `month`: the one the line's figures are for, where the money moves. */
  onMoveLine: (id: Id, over: number, month: MonthKey) => void;
  onUpcoming: (row: HomeUpcomingRow) => void;
  onUpcomingMenu: (row: HomeUpcomingRow) => void;
  onValidate: (row: HomeUpcomingRow) => void;
  onUnplanned: () => void;
};

export function MonthRows({
  model,
  onLine,
  onMoveLine,
  onUpcoming,
  onUpcomingMenu,
  onValidate,
  onUnplanned,
}: { model: HomeModel } & MonthRowsActions) {
  const items: ReactElement[] = [];
  items.push(
    <SectionTitle key="lines-title">{HOME_COPY.sections.lines}</SectionTitle>,
  );
  if (model.noLines) {
    items.push(
      <EmptyState
        key="no-lines"
        variant="section"
        title={HOME_COPY.noLines}
        action={
          <Button
            variant="text"
            label={HOME_COPY.addLine}
            onPress={() =>
              router.push({
                pathname: "/plan/line/[id]",
                params: { id: "new" },
              })
            }
          />
        }
      />,
    );
  }
  for (const row of model.lines) {
    items.push(
      <LineRow
        key={row.line.id}
        row={row}
        onPress={() => onLine(row.line.id, row.month)}
        onMove={() =>
          row.view.move !== null &&
          onMoveLine(row.line.id, row.view.move, row.month)
        }
      />,
    );
  }
  if (model.unplanned.visible) {
    items.push(
      <UnplannedRow
        key="unplanned"
        view={model.unplanned}
        onPress={onUnplanned}
      />,
    );
  }
  if (model.showUpcoming) {
    items.push(
      <SectionTitle
        key="upcoming-title"
        note={model.kind === "current" ? HOME_COPY.upcomingNote : undefined}
      >
        {HOME_COPY.sections.upcoming}
      </SectionTitle>,
    );
    if (model.nothingDue)
      items.push(
        <EmptyState
          key="nothing"
          variant="section"
          title={HOME_COPY.nothingDue}
        />,
      );
    for (const row of model.upcoming) {
      items.push(
        <UpcomingRow
          key={`${row.item.lineId}-${row.item.month}`}
          row={row}
          onPress={() => onUpcoming(row)}
          onLongPress={() => {
            haptic("longPress");
            onUpcomingMenu(row);
          }}
          onValidate={() => onValidate(row)}
        />,
      );
    }
  }
  return <>{items}</>;
}
