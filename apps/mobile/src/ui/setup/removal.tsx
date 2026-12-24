// _Supprimer_ in a setup row's sheet (setup.md § Interactions): the button,
// right above _Enregistrer_, and the snackbar that offers _Annuler_ once the
// row is gone (patterns § Undo).
import { useState } from "react";
import { PLAN_COPY } from "../plan/copy";
import { writeErrorMessage } from "../plan/useOnline";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { pressOnce } from "../system/press-once";
import { useSnackbar } from "../system/snackbar";

/**
 * Acts once: a second tap lands while the sheet leaves, and would find the
 * row gone. `onPress` answers false when it removed nothing: it may come again.
 */
export function RemoveButton({
  disabled,
  onPress,
}: {
  disabled: boolean;
  onPress: () => boolean;
}) {
  const [guard] = useState(pressOnce);
  return (
    <Button
      variant="text"
      tone="error"
      fullWidth
      label={PLAN_COPY.remove}
      disabled={disabled}
      onPress={() =>
        guard.press(() => {
          if (!onPress()) guard.rendered();
        })
      }
    />
  );
}

/**
 * Runs a removal, which answers with its undo; a failure says why. After a
 * dialog (`asked`) it offers no _Annuler_: never both (patterns § Dialog rules).
 */
export function useRemoval() {
  const snackbar = useSnackbar();
  const fail = (error: unknown) => {
    haptic("reject");
    snackbar.show({ message: writeErrorMessage(error) });
  };
  return async (
    done: string,
    remove: () => Promise<() => Promise<unknown>>,
    asked = false,
  ): Promise<void> => {
    try {
      const undo = await remove();
      if (asked) {
        haptic("confirm");
        return snackbar.show({ message: done });
      }
      snackbar.show({
        message: done,
        action: {
          label: PLAN_COPY.undo,
          onPress: () => void undo().catch(fail),
        },
      });
    } catch (error) {
      fail(error);
    }
  };
}
