import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { ComptesDetail } from "@/ui/accounts/ComptesDetail";
import { FilledPocketArt } from "@/ui/objects/FilledPocket";

export default function PotRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <ComptesDetail
      kind="pot"
      id={id as Id}
      renderPot={(pot) => (
        <FilledPocketArt
          variant="detail"
          view={pot.tile}
          lid={pot.reached}
          laterLevel={pot.laterLevel}
        />
      )}
    />
  );
}
