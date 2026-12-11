"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { AHEAD_COPY } from "./ahead-view";

export type AheadViewName = "coming" | "year";

const HREF: Record<AheadViewName, string> = {
  coming: "/ahead",
  year: "/ahead/year",
};

/**
 * _À venir_ (h1) and its own segmented button _Les mois à venir | Vue année_
 * (ahead.md § Entry points): each view is its own route.
 */
export function AheadHeader({ view }: { view: AheadViewName }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <>
      <TopAppBar title={AHEAD_COPY.title} />
      <SegmentedButtons
        label={AHEAD_COPY.title}
        className="mb-4"
        value={view}
        options={[
          { value: "coming", label: AHEAD_COPY.coming },
          { value: "year", label: AHEAD_COPY.year },
        ]}
        onChange={(next) => {
          if (next !== view) start(() => router.push(HREF[next]));
        }}
      />
    </>
  );
}
