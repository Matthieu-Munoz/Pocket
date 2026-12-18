// The explanation before Android's permission prompt (patterns.md §
// Permission, step 1): a native alert dialog over Home with its own text
// buttons, _Activer les rappels_ and _Pas maintenant_. Back and a scrim tap
// are _Pas maintenant_; Pocket doesn't ask again on its own.

import { NOTIFICATIONS_COPY } from "@pocket/shared";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";

const COPY = NOTIFICATIONS_COPY.permission;

export function PermissionDialog({
  onEnable,
  onLater,
}: {
  onEnable: () => void;
  onLater: () => void;
}) {
  return (
    <ConfirmDialog
      title={COPY.title}
      body={COPY.body}
      confirm={COPY.enable}
      cancel={COPY.later}
      onConfirm={onEnable}
      onClose={onLater}
    />
  );
}
