// The history from Comptes or Rapports is a stack entry. The Activité tab beneath it
// keeps its own search, filters and month.
import { idSchema, monthKeySchema, REPORT_BARS } from "@pocket/shared";
import { Redirect, useLocalSearchParams } from "expo-router";
import { HistoryScreen } from "@/ui/activity/HistoryScreen";

export default function HistoryRoute() {
  const params = useLocalSearchParams<{
    report?: string;
    lines?: string;
    month?: string;
    since?: string;
    account?: string | string[];
    pot?: string | string[];
    line?: string | string[];
  }>();
  const kinds = (["account", "pot", "line"] as const).filter(
    (kind) => params[kind] !== undefined,
  );
  const from = monthKeySchema.safeParse(params.since);
  const since = from.success ? from.data : undefined;
  if (params.report !== undefined) {
    const bar = REPORT_BARS.find((b) => b === params.report);
    const month = monthKeySchema.optional().safeParse(params.month);
    const lines = idSchema
      .array()
      .safeParse(
        typeof params.lines === "string"
          ? params.lines.split(",")
          : (params.lines ?? []),
      );
    if (
      !bar ||
      kinds.length ||
      !month.success ||
      !lines.success ||
      (bar === "unplanned" && lines.data.length)
    )
      return <Redirect href="/reports" />;
    return (
      <HistoryScreen
        key={`${bar}:${params.month}:${params.lines}`}
        since={since}
        subject={{
          kind: "reportBar",
          bar,
          month: month.data ?? null,
          lines: lines.data,
        }}
      />
    );
  }
  const kind = kinds[0];
  if (!kind || kinds.length !== 1) return <Redirect href="/accounts" />;
  const raw = params[kind];
  const id = idSchema.safeParse(
    Array.isArray(raw) && raw.length === 1 ? raw[0] : raw,
  );
  if (!id.success) return <Redirect href="/accounts" />;
  return (
    <HistoryScreen
      key={`${kind}:${id.data}`}
      since={since}
      subject={{ kind, id: id.data }}
    />
  );
}
