// The launch dialog (patterns.md § App update (Android), step 1): a native
// alert dialog with its own text buttons, _Installer_ and _Plus tard_. Back
// and a scrim tap are _Plus tard_: the dialog comes back for the next build.

import { UPDATE_COPY } from "@pocket/shared";
import { ConfirmDialog } from "@/ui/system/ConfirmDialog";

export function UpdateDialog({
  onInstall,
  onLater,
}: {
  onInstall: () => void;
  onLater: () => void;
}) {
  return (
    <ConfirmDialog
      title={UPDATE_COPY.dialogTitle}
      body={UPDATE_COPY.dialogBody}
      confirm={UPDATE_COPY.install}
      cancel={UPDATE_COPY.later}
      onConfirm={onInstall}
      onClose={onLater}
    />
  );
}
