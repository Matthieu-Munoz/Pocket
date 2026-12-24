"use client";

import { redirect } from "next/navigation";
import { useAddress } from "@/ui/pocket/use-address";
import { PlanRoute } from "./plan-route";
import { PlanSkeleton } from "./plan-skeleton";

/** Plan for its address, read in the browser: the server never gets the line. */
export function PlanFromAddress() {
  const address = useAddress("/plan");
  if (!address) return <PlanSkeleton />;
  const one = (key: string) => address.params.get(key) ?? undefined;
  if (one("panel") === "subscriptions") redirect("/subscriptions");
  return (
    <PlanRoute
      params={{
        month: one("month"),
        all: one("all"),
        archived: one("archived"),
        line: one("line"),
        group: one("group"),
        kind: one("kind"),
        pot: one("pot"),
        from: one("from"),
        panel: one("panel"),
        source: one("source"),
      }}
    />
  );
}
