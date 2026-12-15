// A form in a modal bottom sheet (system-components § Bottom sheets; plan.md
// § Group editor; setup.md's sheets): `surfaceContainerLow`, the title in
// `headlineSmall` (the trigger's label), the fields, then one full-width
// Pocket primary button, no _Annuler_ (D31). Drag, back and the scrim
// dismiss it. With changes (patterns § Leaving unsaved changes) drag and the
// scrim do nothing, and back asks _Abandonner les modifications ?_: the
// values live with the caller, so _Continuer l’édition_ brings the sheet
// back as it was. With the keyboard up (patterns § Keyboard and IME) Compose
// lifts the sheet onto it; the fields' scroll area shrinks to what is left,
// so the title and the button stay in view, and the focused field scrolls
// into view.
import {
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import { elevation, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DiscardDialog } from "../add/sheets";
import { textStyle } from "../fonts";
import { closeAfter } from "../settle";
import { Button } from "../system/Button";
import {
  SHEET_BOTTOM,
  sheetChrome,
  sheetMaxHeight,
  sheetWidth,
} from "../system/keyboard";
import { PocketHost } from "../system/PocketHost";
import { ScrollPress } from "../system/Pressable";
import { useSheetKeyboard } from "../system/Screen";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { pressOnce } from "./press-once";

export function FormSheet({
  title,
  subtitle,
  dirty,
  prose = false,
  onClose,
  action,
  children,
}: {
  title: string;
  /**
   * What the sheet acts on, under the title (_Compte courant_), in the fixed
   * header: the fields scroll under it, never over it (G-9).
   */
  subtitle?: string;
  /** Leaving asks first. */
  dirty: boolean;
  /**
   * Paragraphs under the title (a typed confirmation): the title on their
   * edge, `space.4`, not 8dp in from it (ledger MF-1).
   */
  prose?: boolean;
  /** Dismissed (after _Abandonner_ when dirty), or closed after a save. */
  onClose: () => void;
  /** The full-width primary button (and anything right above it). */
  action: (close: () => void) => ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const ref = useRef<ModalBottomSheetRef>(null);
  const [asking, setAsking] = useState(false);
  const sheetKeyboard = useSheetKeyboard();
  const { keyboard } = sheetKeyboard;
  // The title and the action grow with the font scale: measured, they give
  // the scroll area all that is left and no more.
  const [titleHeight, setTitleHeight] = useState(0);
  const [actionHeight, setActionHeight] = useState(0);
  const close = () => {
    const sheet = ref.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, onClose);
  };
  return (
    <>
      {asking ? null : (
        <ScrollPress on={false}>
          <PocketHost style={styles.host}>
            <ModalBottomSheet
              ref={ref}
              onDismissRequest={() => (dirty ? setAsking(true) : onClose())}
              skipPartiallyExpanded
              sheetGesturesEnabled={!dirty}
              properties={{
                shouldDismissOnBackPress: true,
                shouldDismissOnClickOutside: !dirty,
              }}
              containerColor={theme.colors.surfaceContainerLow}
              scrimColor={withOpacity(
                theme.colors.scrim,
                elevation.scrimOpacity,
              )}
            >
              <RNHostView matchContents={{ vertical: true }}>
                <View style={[styles.sheet, { width: sheetWidth(width) }]}>
                  <View
                    onLayout={(e) =>
                      setTitleHeight(e.nativeEvent.layout.height)
                    }
                  >
                    <Text
                      accessibilityRole="header"
                      style={[
                        textStyle("headlineSmall"),
                        styles.title,
                        prose && styles.proseTitle,
                        subtitle !== undefined && styles.titleOverSubtitle,
                        { color: theme.colors.onSurface },
                      ]}
                    >
                      {title}
                    </Text>
                    {subtitle !== undefined ? (
                      <Text
                        style={[
                          textStyle("bodyLarge"),
                          styles.title,
                          prose && styles.proseTitle,
                          { color: theme.colors.onSurfaceVariant },
                        ]}
                      >
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                  <ScrollPress>
                    <ScrollView
                      ref={sheetKeyboard.ref}
                      nestedScrollEnabled
                      keyboardShouldPersistTaps="handled"
                      onLayout={sheetKeyboard.onLayout}
                      onScroll={sheetKeyboard.onScroll}
                      scrollEventThrottle={16}
                      onScrollBeginDrag={sheetKeyboard.onScrollBeginDrag}
                      style={{
                        maxHeight: sheetMaxHeight({
                          window: height,
                          top: insets.top,
                          bottom: insets.bottom,
                          chrome: sheetChrome({
                            title: titleHeight,
                            action: actionHeight,
                            padding: SHEET_BOTTOM,
                          }),
                          keyboard,
                        }),
                      }}
                      contentContainerStyle={styles.fields}
                    >
                      {children}
                    </ScrollView>
                  </ScrollPress>
                  <View
                    onLayout={(e) =>
                      setActionHeight(e.nativeEvent.layout.height)
                    }
                    style={styles.action}
                  >
                    {action(close)}
                  </View>
                </View>
              </RNHostView>
            </ModalBottomSheet>
          </PocketHost>
        </ScrollPress>
      )}
      {asking ? (
        <DiscardDialog
          onDiscard={() => {
            setAsking(false);
            onClose();
          }}
          onKeep={() => setAsking(false)}
        />
      ) : null}
    </>
  );
}

/**
 * The sheet's one full-width primary button (_Enregistrer_). A double tap
 * acts once (ledger R2, `pressOnce`): the second tap lands before the
 * caller's `saving` is rendered, so the button holds until it renders again.
 */
export function SheetButton({
  label,
  onPress,
  loading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const [guard] = useState(pressOnce);
  // A render after the tap: the caller's state is on screen.
  const [, rerender] = useState(0);
  useEffect(() => guard.rendered());
  return (
    <Button
      variant="primary"
      label={label}
      fullWidth
      loading={loading}
      disabled={disabled}
      onPress={() =>
        guard.press(
          () => {
            rerender((n) => n + 1);
            onPress();
          },
          { loading },
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 1, height: 1 },
  sheet: { paddingBottom: SHEET_BOTTOM },
  title: { paddingHorizontal: space[6], paddingBottom: space[4] },
  proseTitle: { paddingHorizontal: space[4] },
  titleOverSubtitle: { paddingBottom: space[1] },
  fields: {
    paddingHorizontal: space[4],
    gap: space[4],
    paddingBottom: space[2],
  },
  action: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[2] },
});
