"use client";

import { redirect } from "next/navigation";
import { useRef } from "react";
import { useAddress } from "@/ui/pocket/use-address";
import { TitleKept } from "@/ui/system/use-object-title";
import { nextSays } from "./line-said";
import { PlanRoute } from "./plan-route";
import { PlanSkeleton } from "./plan-skeleton";

/** Plan for its address, read in the browser: the server never gets the line. */
export function PlanFromAddress() {
  const before = useRef(nextSays());
  const address = useAddress("/plan", () => {
    before.current = nextSays();
  });
  if (!address) return <PlanSkeleton />;
  const one = (key: string) => address.params.get(key) ?? undefined;
  if (one("panel") === "subscriptions") redirect("/subscriptions");
  return (
    <>
      <TitleKept of="Plan" path="/plan" />
      <PlanRoute
        arrival={address.arrival}
        before={before}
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
    </>
  );
}
