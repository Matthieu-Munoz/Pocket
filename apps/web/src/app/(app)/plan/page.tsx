import type { Metadata } from "next";
import { EmptyState } from "@/ui/pocket/empty-state";
import { TopAppBar } from "@/ui/system/top-app-bar";

export const metadata: Metadata = { title: "Plan" };

// Placeholder until the web-plan lane (wave 1b) builds the Plan screen.
export default function PlanPage() {
  return (
    <div className="mx-auto w-full max-w-[45rem] px-4 min-[600px]:px-6 min-[840px]:px-8">
      <TopAppBar title="Plan" />
      <EmptyState icon="edit_note" title="Ton plan est vide" />
    </div>
  );
}
