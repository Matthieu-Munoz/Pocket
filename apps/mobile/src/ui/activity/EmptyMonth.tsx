// Activité's month with nothing in it (activite lock, `.nil`): the sentence
// over one tonal button, _Voir le plan de …_ for a month ahead, _Ajouter une
// dépense_ otherwise.
import type { IsoDate, MonthKey } from "@pocket/shared";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";
import { ACTIVITY_COPY as C } from "./copy";
import { openAddOn, openPlan } from "./routes";

export function EmptyMonth({
  month,
  future,
  planLabel,
  addOn,
}: {
  month: MonthKey;
  future: boolean;
  planLabel: string;
  /** A past month's last day, where Add opens; null for today. */
  addOn: IsoDate | null;
}) {
  return (
    <EmptyState
      variant="lock"
      title={C.emptyMonth}
      action={
        future ? (
          <Button
            variant="tonal"
            label={planLabel}
            onPress={() => openPlan(month)}
          />
        ) : (
          <Button
            variant="tonal"
            label={C.addExpense}
            onPress={() => openAddOn({ date: addOn })}
          />
        )
      }
    />
  );
}
