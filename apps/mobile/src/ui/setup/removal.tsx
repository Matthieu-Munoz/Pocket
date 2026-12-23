// _Supprimer_ in a setup row's sheet (setup.md § Interactions): the button,
// right above _Enregistrer_, and the snackbar that offers _Annuler_ once the
// row is gone (patterns § Undo).
import { PLAN_COPY } from "../plan/copy";
import { writeErrorMessage } from "../plan/useOnline";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { useSnackbar } from "../system/snackbar";

export function RemoveButton({
  disabled,
  onPress,
}: {
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Button
      variant="text"
      tone="error"
      fullWidth
      label={PLAN_COPY.remove}
      disabled={disabled}
      onPress={onPress}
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
