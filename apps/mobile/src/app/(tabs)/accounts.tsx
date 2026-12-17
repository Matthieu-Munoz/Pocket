import { ComptesList } from "@/ui/accounts/ComptesList";
import { ComptesPocket } from "@/ui/accounts/ComptesPocket";
import { ComptesSkeleton } from "@/ui/accounts/ComptesSkeleton";
import { FilledPocketArt } from "@/ui/objects/FilledPocket";

export default function AccountsTab() {
  return (
    <ComptesList
      loading={<ComptesSkeleton />}
      renderPocket={(props) => <ComptesPocket {...props} />}
      renderPot={(pot) => (
        <FilledPocketArt variant="list" view={pot.tile} lid={pot.reached} />
      )}
    />
  );
}
