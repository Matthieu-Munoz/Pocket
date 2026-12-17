// The container of every modal bottom sheet that isn't a form
// (system-components § Bottom sheets): _Choisir un mois_, _D’où vient ce
// chiffre_, the sync sheets, a device's. A form is a `FormSheet`, Add's
// pickers an `AddSheet`. The title, what is pinned under it and the footer
// are measured (they grow with the font scale); the content scrolls in what
// is left under the status bar, so nothing is cut and nothing sits under the
// navigation bar (owner round 3, item 2). Drag, back and the scrim dismiss.
import {
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import { elevation, space } from "@pocket/tokens";
import { type ReactNode, type Ref, useRef, useState } from "react";
import {
  ScrollView,
  type ScrollViewInstance,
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
import { Icon, type SymbolName } from "./Icon";
import { IconButton } from "./IconButton";
import { infoSheetCap, SHEET_BOTTOM, sheetWidth } from "./keyboard";
import { PocketHost } from "./PocketHost";
import { ScrollPress } from "./Pressable";
import { SHEET_END, SHEET_SCRIM, SheetHeader } from "./SheetHeader";

/** Slides the sheet out, then `then` (or `onClose` without one). */
export type CloseSheet = (then?: () => void) => void;

export function InfoSheet({
  title,
  closeLabel,
  locked,
  icon,
  header,
  onClose,
  children,
  footer,
  scrollRef,
  cross = false,
}: {
  title: string;
  /** A labelled close button beside the title, when the sheet calls for one. */
  closeLabel?: string;
  /** "outside" keeps Back for a discard prompt. True also locks Back and
   * the close button until the write finishes. The owner can still hide it. */
  locked?: boolean | "outside";
  /** Above the title (_Activer la synchronisation ?_'s `sync_lock`). */
  icon?: SymbolName;
  /** Pinned under the title, above the content (_Revenir à ce mois-ci_). */
  header?: (close: CloseSheet) => ReactNode;
  onClose: () => void;
  children: (close: CloseSheet) => ReactNode;
  /** Pinned under the content: the sheet's one button. */
  footer?: ReactNode | ((close: CloseSheet) => ReactNode);
  scrollRef?: Ref<ScrollViewInstance>;
  /** A Pocket object's sheet: the page's paper, _Fermer_ and no handle. */
  cross?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const ref = useRef<ModalBottomSheetRef>(null);
  const [titleHeight, setTitleHeight] = useState(0);
  const [footerHeight, setFooterHeight] = useState(0);
  const close: CloseSheet = (then) => {
    const sheet = ref.current;
    closeAfter(sheet ? () => sheet.hide() : undefined, then ?? onClose);
  };
  const foot = typeof footer === "function" ? footer(close) : footer;
  const footed = foot !== undefined && foot !== null;
  return (
    <ScrollPress on={false}>
      <PocketHost style={styles.host} pointerEvents="none">
        <ModalBottomSheet
          ref={ref}
          onDismissRequest={() => {
            if (locked !== true) onClose();
          }}
          sheetGesturesEnabled={locked ? false : undefined}
          properties={
            locked
              ? {
                  shouldDismissOnBackPress: locked !== true,
                  shouldDismissOnClickOutside: false,
                }
              : undefined
          }
          skipPartiallyExpanded
          showDragHandle={!cross}
          containerColor={cross ? colors.surface : colors.surfaceContainerLow}
          scrimColor={withOpacity(
            colors.scrim,
            cross ? SHEET_SCRIM : elevation.scrimOpacity,
          )}
        >
          <RNHostView matchContents={{ vertical: true }}>
            <View
              style={[
                styles.sheet,
                cross && styles.crossed,
                { width: sheetWidth(width) },
              ]}
            >
              <View
                onLayout={(e) => setTitleHeight(e.nativeEvent.layout.height)}
              >
                {cross ? (
                  <SheetHeader title={title} onClose={() => close()} />
                ) : (
                  <View
                    style={closeLabel ? styles.titleWithClose : styles.title}
                  >
                    {icon ? (
                      <Icon name={icon} color={colors.onSurfaceVariant} />
                    ) : null}
                    <Text
                      accessibilityRole="header"
                      style={[
                        textStyle("headlineSmall"),
                        { color: colors.onSurface },
                        closeLabel && styles.wrap,
                      ]}
                    >
                      {title}
                    </Text>
                    {closeLabel ? (
                      <IconButton
                        icon="close"
                        label={closeLabel}
                        disabled={locked === true}
                        onPress={() => {
                          if (locked !== true) close();
                        }}
                      />
                    ) : null}
                  </View>
                )}
                {header?.(close)}
              </View>
              <ScrollPress>
                <ScrollView
                  ref={scrollRef}
                  nestedScrollEnabled
                  style={{
                    maxHeight: infoSheetCap({
                      window: height,
                      top: insets.top,
                      bottom: insets.bottom,
                      title: titleHeight + (cross ? SHEET_END : 0),
                      handle: cross ? 0 : undefined,
                      footer: footed ? footerHeight : null,
                    }),
                  }}
                >
                  {children(close)}
                </ScrollView>
              </ScrollPress>
              {footed ? (
                <View
                  onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
                  style={styles.footer}
                >
                  {foot}
                </View>
              ) : null}
            </View>
          </RNHostView>
        </ModalBottomSheet>
      </PocketHost>
    </ScrollPress>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", width: 0, height: 0 },
  sheet: { paddingBottom: SHEET_BOTTOM },
  crossed: { paddingBottom: SHEET_BOTTOM + SHEET_END },
  title: {
    paddingHorizontal: space[6],
    paddingBottom: space[4],
    gap: space[3],
  },
  titleWithClose: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingBottom: space[3],
  },
  wrap: { flex: 1 },
  footer: { paddingHorizontal: space[4], paddingTop: space[4] },
});
