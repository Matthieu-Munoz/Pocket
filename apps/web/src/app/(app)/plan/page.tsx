import type { Metadata } from "next";
import { PlanFromAddress } from "./plan-from-address";

export const metadata: Metadata = { title: "Plan" };

/**
 * Plan shows the month’s margin, grouped lines and thirteen-month outlook, or a line
 * editor in the detail pane (`#line=<id>` or `#line=new&group=<id>`).
 * `?month=YYYY-MM` picks the month, `?all=1` shows lines that start later,
 * `?archived=1` lists the archived lines, `#line=new&from=<id>` copies a line. `panel` selects groups, subscriptions,
 * split payments, a provision or a shortfall. One page whatever it opens on:
 * the browser reads its address and its store (`PlanFromAddress`).
 */
export default function PlanPage() {
  return <PlanFromAddress />;
}
