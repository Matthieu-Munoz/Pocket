// A Plan form on its own full screen (plan.md § Instalment purchase, §
// Set-aside: `close`, the title, _Enregistrer_ pinned at the bottom, the
// form's result strip pinned just above it, audit P12). The save is a
// command on the local store (local-first plan, Task RMP1): it works
// offline. Leaving with changes asks once (patterns § Leaving unsaved
// changes); a save leaves as soon as the store has it (as the line editor
// does).
import { space } from "@pocket/tokens";
import { router, usePreventRemove } from "expo-router";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { type ScrollViewInstance, StyleSheet, View } from "react-native";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { DiscardDialog } from "../system/ConfirmDialog";
import { FormError } from "../system/FormError";
import { Screen, ScreenScrollView } from "../system/Screen";
import { PLAN_COPY as C } from "./copy";
import { leaveGate, writeThenLeave } from "./editor-writes";
import { writeErrorMessage } from "./useOnline";

/** The store shows a write at once: nothing to fetch once the screen has gone. */
const refreshBehind = () => Promise.resolve();

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

/**
 * The screen's save: `write` sends it; a failure shows at the top with
 * _Réessayer_. Returns `save` for the pinned button and the state to show.
 */
export function usePlanFormSave(dirty: boolean) {
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [left, setLeft] = useState(false);
  const [discard, setDiscard] = useState<(() => void) | null>(null);
  const [afterGone] = useState(leaveGate);
  useEffect(() => () => afterGone.gone(), [afterGone]);
  const disablePrevention = usePreventRemove(dirty && !left, ({ repeat }) => {
    setDiscard(() => () => {
      setLeft(true);
      repeat();
    });
  });
  const leave = (then?: () => void) => {
    if (then) afterGone.arm(then);
    setLeft(true);
    disablePrevention();
    goBack();
  };
  const pending = useRef(false);
  const run = async (write: () => Promise<unknown>) => {
    if (pending.current) return;
    pending.current = true;
    setFormError(null);
    setSaving(true);
    try {
      await writeThenLeave(write, leave, refreshBehind);
    } catch (error) {
      setFormError(writeErrorMessage(error));
      pending.current = false;
      setSaving(false);
    }
  };
  const close = () => (dirty ? setDiscard(() => leave) : leave());
  return {
    saving,
    formError,
    run,
    close,
    discard,
    setDiscard,
    cancel: () => leave(),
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
          <FormError message={form.formError} onRetry={onSave} />
          {children}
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
        <DiscardDialog
          onDiscard={() => {
            const go = form.discard;
            form.setDiscard(null);
            go?.();
          }}
          onKeep={() => form.setDiscard(null)}
        />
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
});
