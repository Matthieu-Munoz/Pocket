// Edit a pot (accounts.md § Routes): `/pots/[id]/edit`.
import type { Id } from "@pocket/shared";
import { useLocalSearchParams } from "expo-router";
import { PotFormScreen } from "@/ui/accounts/AccountForms";

export default function EditPotRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PotFormScreen mode="edit" id={id as Id} />;
}
