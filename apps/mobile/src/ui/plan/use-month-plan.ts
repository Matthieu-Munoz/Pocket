// What Plan plans for one line in one month, read as Plan reads it
// (`planView` over the store's `planBundle`): its amount after any override,
// and the rollover carried into it. The override sheet compares with it
// (audit question 9: _au lieu de_ is the month's plan before the change).
import type { Cents, MonthKey } from "@pocket/shared";
import { useMemo } from "react";
import { deviceToday } from "@/data/today";
import { editorMonth } from "./editor-month";
import {
  buildPlanContext,
  planContextOf,
  planSourceFrom,
  planView,
} from "./plan-data";
import { usePlanBundle, usePocketData } from "./pocket-store";

/** Null while the store hasn't answered, or when the line plans nothing that month. */
export function useLineMonthPlan(
  lineId: string,
  month: MonthKey,
): { planned: Cents; carried: Cents } | null {
  const today = deviceToday();
  const { data } = usePocketData(today);
  const bundle = usePlanBundle(today, month);
  return useMemo(() => {
    if (!data) return null;
    const ctx = bundle
      ? planContextOf(bundle)
      : buildPlanContext(planSourceFrom(data), today);
    const amount = editorMonth(planView(month, ctx), lineId, ctx).monthAmount;
    return amount && { planned: amount.planned, carried: amount.carried };
  }, [data, bundle, today, month, lineId]);
}
