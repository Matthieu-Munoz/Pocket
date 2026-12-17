import { EmptyState } from "@/ui/pocket/empty-state";
import { Button } from "@/ui/system/button";
import { AHEAD_COPY } from "./ahead-view";

/** À venir's wide page (max 1440px). */
export const AHEAD_PAGE =
  "mx-auto w-full px-4 medium:px-6 expanded:px-8 large:max-w-360";

/** No plan (ahead.md § States): _Rien de prévu pour l’instant_, _Ajouter une ligne_. */
export function NoPlan() {
  return (
    <EmptyState
      icon="calendar_view_month"
      title={AHEAD_COPY.noPlan}
      action={
        <Button variant="tonal" href="/plan?line=new">
          {AHEAD_COPY.addLine}
        </Button>
      }
    />
  );
}
