// Activity filtered by one line for a month (activity.md § Filtered by a
// line), pushed from a Home line row: `/line/<id>?month=2026-12`; `id`
// `unplanned` is Home's _Hors plan_ row (Activity filtered to _Hors plan_).
import type { Id, MonthKey } from "@pocket/shared";
import { monthKeySchema } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { LineActivityScreen } from "@/ui/activity/LineActivityScreen";

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default function LineActivityRoute() {
  const raw = useLocalSearchParams<{ id?: string; month?: string }>();
  const id = (one(raw.id) ?? "unplanned") as Id | "unplanned";
  const parsed = monthKeySchema.safeParse(one(raw.month));
  const month: MonthKey | null = parsed.success ? parsed.data : null;
  return <LineActivityScreen lineId={id} month={month} />;
}
