"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { REPORTS_COPY } from "./reports-view";

/** Report 1's range: _6 mois | 12 mois_ (`?range=12`), keeping report 2's month. */
export function RangeButtons({
  range,
  month,
}: {
  range: 6 | 12;
  month: string | null;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <SegmentedButtons
      label={REPORTS_COPY.monthly}
      value={range === 12 ? "12" : "6"}
      options={[
        { value: "6", label: REPORTS_COPY.range6 },
        { value: "12", label: REPORTS_COPY.range12 },
      ]}
      onChange={(next) => {
        const search = new URLSearchParams();
        if (next === "12") search.set("range", "12");
        if (month) search.set("month", month);
        const query = search.toString();
        start(() =>
          router.push(query ? `/reports?${query}` : "/reports", {
            scroll: false,
          }),
        );
      }}
    />
  );
}
