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
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { textStyle } from "../fonts";
import { closeAfter } from "../settle";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { Button } from "./Button";
import { DiscardDialog } from "./ConfirmDialog";
import {
  SHEET_BOTTOM,
  sheetChrome,
  sheetMaxHeight,
  sheetWidth,
} from "./keyboard";
import { PocketHost } from "./PocketHost";
import { ScrollPress } from "./Pressable";
import { pressOnce } from "./press-once";
import { useSheetKeyboard } from "./Screen";
import { SHEET_END, SHEET_SCRIM, SheetHeader } from "./SheetHeader";
import { type SheetScroll, SheetScrollContext } from "./screen-scroll";

/** Less than this over the keys doesn't show an amount and its answer. */
const CRAMPED = space[20] * 2;

export function FormSheet({
  title,
  subtitle,
  dirty,
  saving = false,
  prose = false,
  cross = false,
  keypad,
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
  /** Keep the draft and error host until a non-cancellable save settles. */
  saving?: boolean;
  /**
   * Paragraphs under the title (a typed confirmation): the title on their
   * edge, `space.4`, not 8dp in from it (ledger MF-1).
   */
  prose?: boolean;
  /**
   * A Pocket object's sheet: the page's paper, _Fermer_ and no handle, its
   * action in the middle.
   */
  cross?: boolean;
  /**
   * Pocket's keys, along the sheet's bottom edge: the sheet then has no
   * field for the system's keyboard.
   */
  keypad?: (bottomInset: number) => ReactNode;
  /** Dismissed (after _Abandonner_ when dirty), or closed after a save. */
  onClose: () => void;
  /**
   * The primary button (and anything right above it): full width, or in a
   * `cross` sheet as wide as its label, centred at the foot, `object` size
   * (pocket-objects.md § sheets).
   */
  action: (close: () => void) => ReactNode;
  children: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const ref = useRef<ModalBottomSheetRef>(null);
  const [asking, setAsking] = useState(false);
  // Android's back hides the native sheet before anything is asked: kept,
  // it is mounted anew. The cross leaves it in place under the question.
  const hidden = useRef(false);
  const [times, setTimes] = useState(0);
  const sheetKeyboard = useSheetKeyboard();
  const { keyboard, ref: area } = sheetKeyboard;
  const offset = useRef(0);
  // The title and the action grow with the font scale: measured, they give
  // the scroll area all that is left and no more.
  const [titleHeight, setTitleHeight] = useState(0);
  const [actionHeight, setActionHeight] = useState(0);
  const [keysHeight, setKeysHeight] = useState(0);
  const close = () => {
    const sheet = ref.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, onClose);
  };
  /** Back, the scrim and the cross: what was typed is asked about first. */
  const dismiss = (exit: () => void, native = false) => {
    if (saving) return;
    if (!dirty) return exit();
    hidden.current = native;
    setAsking(true);
  };
  const keep = () => {
    setAsking(false);
    if (!hidden.current) return;
    offset.current = 0;
    setTimes((n) => n + 1);
  };
  const { surface, surfaceContainerLow, scrim } = theme.colors;
  const bottom = keypad ? 0 : insets.bottom;
  const room = sheetMaxHeight({
    window: height,
    top: insets.top,
    bottom,
    chrome: sheetChrome({
      title: titleHeight,
      // With keys, the action scrolls with the fields.
      action: keypad ? keysHeight : actionHeight,
      padding: keypad ? 0 : SHEET_BOTTOM + (cross ? SHEET_END : 0),
      handle: cross ? 0 : undefined,
    }),
    keyboard,
  });
  // A window too short for the keys and the amount: the keys scroll too.
  const cramped = keypad !== undefined && room < CRAMPED;
  const most = cramped ? room + keysHeight : room;
  const scroll = useMemo<SheetScroll>(
    () => ({ view: area, offset, most }),
    [area, most],
  );
  const keys = keypad ? (
    <View onLayout={(e) => setKeysHeight(e.nativeEvent.layout.height)}>
      {keypad(insets.bottom)}
    </View>
  ) : null;
  const ending = (
    <View
      onLayout={(e) => setActionHeight(e.nativeEvent.layout.height)}
      style={[
        styles.action,
        cross && styles.middle,
        keypad !== undefined && styles.overKeys,
      ]}
    >
      {action(close)}
    </View>
  );
  return (
    <>
      <ScrollPress key={times} on={false}>
        <PocketHost style={styles.host}>
          <ModalBottomSheet
            ref={ref}
            onDismissRequest={() => dismiss(onClose, true)}
            skipPartiallyExpanded
            sheetGesturesEnabled={!dirty && !saving}
            properties={{
              shouldDismissOnBackPress: !saving,
              shouldDismissOnClickOutside: !dirty && !saving,
            }}
            showDragHandle={!cross}
            containerColor={cross ? surface : surfaceContainerLow}
            scrimColor={withOpacity(
              scrim,
              cross ? SHEET_SCRIM : elevation.scrimOpacity,
            )}
            // The keys' own ground goes under the navigation bar.
            contentWindowInsets={keypad ? { top: insets.top } : undefined}
          >
            <RNHostView matchContents={{ vertical: true }}>
              <View
                style={[
                  keypad
                    ? null
                    : cross
                      ? [styles.sheet, styles.crossed]
                      : styles.sheet,
                  { width: sheetWidth(width) },
                ]}
              >
                <View
                  onLayout={(e) => setTitleHeight(e.nativeEvent.layout.height)}
                >
                  {cross ? (
                    <SheetHeader
                      title={title}
                      subtitle={subtitle}
                      onClose={() => dismiss(close)}
                    />
                  ) : (
                    <>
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
                    </>
                  )}
                </View>
                <ScrollPress>
                  <ScrollView
                    ref={area}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    onLayout={sheetKeyboard.onLayout}
                    onScroll={(e) => {
                      offset.current = e.nativeEvent.contentOffset.y;
                      sheetKeyboard.onScroll();
                    }}
                    scrollEventThrottle={16}
                    onScrollBeginDrag={sheetKeyboard.onScrollBeginDrag}
                    style={{ maxHeight: most }}
                    contentContainerStyle={cross ? null : styles.fields}
                  >
                    <SheetScrollContext value={scroll}>
                      {cross ? (
                        <View style={styles.crossedFields}>{children}</View>
                      ) : (
                        children
                      )}
                    </SheetScrollContext>
                    {keypad ? ending : null}
                    {cramped ? keys : null}
                  </ScrollView>
                </ScrollPress>
                {keypad ? null : ending}
                {cramped ? null : keys}
              </View>
            </RNHostView>
          </ModalBottomSheet>
        </PocketHost>
      </ScrollPress>
      {asking ? (
        <DiscardDialog
          onDiscard={() => {
            setAsking(false);
            onClose();
          }}
          onKeep={keep}
        />
      ) : null}
    </>
  );
}

/**
 * The sheet's one primary button (_Enregistrer_), full width, or as wide as
 * its label in a `cross` sheet (`object`). A double tap
 * acts once (ledger R2, `pressOnce`): the second tap lands before the
 * caller's `saving` is rendered, so the button holds until it renders again.
 */
export function SheetButton({
  label,
  onPress,
  loading,
  disabled,
  object = false,
  foot = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** A Pocket object's button, as wide as its label. */
  object?: boolean;
  /** In a first-run sheet the lock draws (the tour's, a usual line's): 48 high. */
  foot?: boolean;
}) {
  const [guard] = useState(pressOnce);
  // A render after the tap: the caller's state is on screen.
  const [, rerender] = useState(0);
  useEffect(() => guard.rendered());
  return (
    <Button
      variant="primary"
      label={label}
      fullWidth={!object}
      object={object}
      foot={foot}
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
  // The native sheet's invisible anchor: Compose draws the sheet itself.
  host: { position: "absolute", width: 1, height: 1 },
  sheet: { paddingBottom: SHEET_BOTTOM },
  crossed: { paddingBottom: SHEET_BOTTOM + SHEET_END },
  title: { paddingHorizontal: space[6], paddingBottom: space[4] },
  proseTitle: { paddingHorizontal: space[4] },
  titleOverSubtitle: { paddingBottom: space[1] },
  fields: {
    paddingHorizontal: space[4],
    gap: space[4],
    paddingBottom: space[2],
  },
  crossedFields: { paddingHorizontal: space[4], gap: space[3] },
  action: { paddingHorizontal: space[4], paddingTop: space[4], gap: space[2] },
  // `.pair`: in the middle, side by side while they fit.
  middle: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    paddingTop: space[2] + space.half,
  },
  overKeys: { paddingBottom: space[3] },
});
