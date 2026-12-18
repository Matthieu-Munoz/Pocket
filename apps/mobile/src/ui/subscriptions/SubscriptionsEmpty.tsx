// Abonnements with none yet (abonnements lock, `.nil`): the sentence over
// _Ajouter un abonnement_.
import { SUBSCRIPTIONS_COPY } from "@pocket/shared";
import { EmptyState } from "../pocket/EmptyState";
import { Button } from "../system/Button";

export function SubscriptionsEmpty({ onAdd }: { onAdd: () => void }) {
  return (
    <EmptyState
      variant="lock"
      title={SUBSCRIPTIONS_COPY.empty}
      action={
        <Button
          variant="primary"
          label={SUBSCRIPTIONS_COPY.add}
          onPress={onAdd}
        />
      }
    />
  );
}
