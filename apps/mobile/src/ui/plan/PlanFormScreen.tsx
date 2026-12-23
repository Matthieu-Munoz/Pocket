// A Plan form on its own full screen (plan.md § Instalment purchase, §
// Set-aside: `close`, the title, _Enregistrer_ pinned at the bottom, the
// form's result strip pinned just above it, audit P12). The save is a
// command on the local store (local-first plan, Task RMP1): it works
// offline. Leaving with changes asks once (patterns § Leaving unsaved
// changes); a save leaves as soon as the store has it (as the line editor
// does).
import { space } from "@pocket/tokens";
import { type ReactNode, type RefObject, useState } from "react";
import { type ScrollViewInstance, StyleSheet, View } from "react-native";
import { Arrival, Arrive } from "../system/Arrive";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { DiscardDialog } from "../system/ConfirmDialog";
import { FormError } from "../system/FormError";
import { haptic } from "../system/haptics";
import { Reveal } from "../system/Reveal";
import { Screen, ScreenScrollView } from "../system/Screen";
import { PLAN_COPY as C } from "./copy";
import { writeThenLeave } from "./editor-writes";
import { useEditorExit } from "./use-editor-exit";
import { writeErrorMessage } from "./useOnline";

/** The store shows a write at once: nothing to fetch once the screen has gone. */
const refreshBehind = () => Promise.resolve();

/**
 * The screen's save: `write` sends it; a failure shows at the top with
 * _Réessayer_. Returns `save` for the pinned button and the state to show.
 */
export function usePlanFormSave(dirty: boolean) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    canEdit,
    saving,
    startSave,
    failedSave,
    leave,
    close,
    discard,
    keep,
  } = useEditorExit(dirty);
  const run = async (write: () => Promise<unknown>) => {
    if (!canEdit()) return;
    startSave();
    setFormError(null);
    try {
      await writeThenLeave(write, leave, refreshBehind);
    } catch (error) {
      haptic("reject");
      setFormError(writeErrorMessage(error));
      failedSave();
    }
  };
  return {
    saving,
    formError,
    run,
    close,
    discard,
    keep,
    cancel: () => {
      if (canEdit()) leave();
    },
  };
}

export function PlanFormScreen({
  title,
  form,
  scrollRef,
  onScrollY,
  onSave,
  strip,
  tray,
  stripScrolls = false,
  children,
}: {
  title: string;
  form: Omit<ReturnType<typeof usePlanFormSave>, "cancel"> & {
    cancel?: () => void;
  };
  scrollRef: RefObject<ScrollViewInstance | null>;
  onScrollY: (y: number) => void;
  onSave: () => void;
  /** The form's live result (`ResultStrip`), pinned above _Enregistrer_. */
  strip?: ReactNode;
  tray?: (cancel: () => void) => ReactNode;
  /**
   * The strip scrolls with the fields, as their last item, instead (the
   * instalment form from 150 %, audit question 10); the button stays pinned.
   */
  stripScrolls?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.screen}>
      <Screen title={title} onBack={form.close} navIcon="back">
        <ScreenScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          onScrollY={onScrollY}
        >
          <Reveal open={form.formError !== null} gap={styles.content.gap}>
            <FormError message={form.formError} onRetry={onSave} />
          </Reveal>
          <Arrival>
            <Arrive index={0} style={styles.fields}>
              {children}
            </Arrive>
          </Arrival>
          {stripScrolls ? strip : null}
        </ScreenScrollView>
        {tray ? (
          tray(form.cancel ?? form.close)
        ) : (
          <BottomBar>
            {stripScrolls ? null : strip}
            <Button
              variant="primary"
              label={C.save}
              fullWidth
              loading={form.saving}
              onPress={onSave}
            />
          </BottomBar>
        )}
      </Screen>
      {form.discard ? (
        <DiscardDialog onDiscard={form.discard} onKeep={form.keep} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[8],
    gap: space[4],
  },
  fields: { gap: space[4] },
});
