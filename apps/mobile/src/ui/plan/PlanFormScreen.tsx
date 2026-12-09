// A Plan form on its own full screen (plan.md § Instalment purchase, §
// Set-aside: `close`, the title, _Enregistrer_ pinned at the bottom), online
// only: offline it says _Disponible en ligne_ and _Enregistrer_ is off.
// Leaving with changes asks once (patterns § Leaving unsaved changes); a
// save leaves as soon as the server has it, and the cache is fetched again
// once the screen has gone (as the line editor does).
import { space } from "@pocket/tokens";
import { router, usePreventRemove } from "expo-router";
import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { type ScrollViewInstance, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { refresh } from "@/data/sync";
import { DiscardDialog } from "../add/sheets";
import { Button } from "../system/Button";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useTheme } from "../theme";
import { PLAN_COPY as C } from "./copy";
import { leaveGate, makeRefreshBehind, writeThenLeave } from "./editor-writes";
import { FormError } from "./FormError";
import { writeErrorMessage } from "./useOnline";

const refreshBehind = makeRefreshBehind(refresh);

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
  const run = async (write: () => Promise<unknown>) => {
    if (saving) return;
    setFormError(null);
    setSaving(true);
    try {
      await writeThenLeave(write, leave, refreshBehind);
    } catch (error) {
      setFormError(writeErrorMessage(error));
      setSaving(false);
    }
  };
  const close = () => (dirty ? setDiscard(() => leave) : leave());
  return { saving, formError, run, close, discard, setDiscard };
}

export function PlanFormScreen({
  title,
  online,
  form,
  scrollRef,
  onScrollY,
  onSave,
  children,
}: {
  title: string;
  online: boolean;
  form: ReturnType<typeof usePlanFormSave>;
  scrollRef: RefObject<ScrollViewInstance | null>;
  onScrollY: (y: number) => void;
  onSave: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <Screen title={title} onBack={form.close} navIcon="close">
        <ScreenScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          onScrollY={onScrollY}
        >
          <FormError message={online ? null : C.onlineOnly} icon="cloud_off" />
          <FormError message={form.formError} onRetry={onSave} />
          {children}
        </ScreenScrollView>
        <View
          style={[
            styles.bottom,
            {
              paddingBottom: space[4] + insets.bottom,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Button
            variant="primary"
            label={C.save}
            fullWidth
            loading={form.saving}
            disabled={!online}
            onPress={onSave}
          />
        </View>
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
  bottom: { paddingHorizontal: space[4], paddingTop: space[3] },
});
