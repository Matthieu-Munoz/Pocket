// One operation in a list (pocket-components § Transaction row): avatar, the
// line (or _Hors plan_, _Virement vers …_), the second line with its meta
// words and their 18dp icons, an optional third line for an account that
// isn't the line's default, and the amount in ink (a transfer's in
// on-surface-variant). One focus stop, read as `RowText.spoken`; the custom
// action _Supprimer_ deletes without the swipe (R30). Search matches get the
// highlighter behind the matched characters, the whole amount when the
// amount matched. In a detail's history (`wrap`) the lines wrap instead of
// being ellipsized, and the meta lines do from 130 % text everywhere; the
// amount stays whole beside the title either way.
import { motion, size, space } from "@pocket/tokens";
import { Fragment } from "react";
import {
  type AccessibilityActionEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ActivityAvatar } from "./ActivityAvatar";
import { ACTIVITY_COPY as C } from "./copy";
import type { MetaPart, RowText } from "./days";

/** Highlight ranges for a text (search), or none. */
export type Highlighter = (text: string) => [number, number][];

export type TransactionRowProps = {
  text: RowText;
  /** Opens the transaction; none for a row that only informs (a deletion in the sync sheet). */
  onPress?: () => void;
  /** The TalkBack action _Supprimer_ (and the swipe, around this row). */
  onDelete?: () => void;
  highlight?: Highlighter;
  /** The amount matched the search: highlighted whole. */
  amountMatch?: boolean;
  /** Lines wrap, never ellipsized (an account's or pot's _Historique_). Default: one line each. */
  wrap?: boolean;
  testID?: string;
};

export function TransactionRow({
  text,
  onPress,
  onDelete,
  highlight,
  amountMatch = false,
  wrap = false,
  testID,
}: TransactionRowProps) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  const tall = text.lines.length > 1;
  const { fontScale } = useWindowDimensions();
  // From 130 % the meta words wrap rather than being cut (MF-1).
  const metaWraps = wrap || stacksAt(fontScale);
  const content = (
    <>
      <ActivityAvatar avatar={text.avatar} />
      <View style={styles.body}>
        <View style={styles.top}>
          <Marked
            text={text.primary}
            ranges={highlight?.(text.primary)}
            wrap={wrap}
            style={[
              textStyle("bodyLarge"),
              styles.primary,
              { color: colors.onSurface },
            ]}
          />
          <View
            style={
              amountMatch
                ? [styles.amountMark, { backgroundColor: pocket.highlight }]
                : null
            }
          >
            <MoneyText
              cents={text.amount.cents}
              kind="real"
              amountStyle="body"
              sign={text.amount.sign}
              style={
                amountMatch
                  ? { color: pocket.onHighlight }
                  : text.amount.neutral
                    ? { color: colors.onSurfaceVariant }
                    : null
              }
            />
          </View>
        </View>
        {text.lines.map((parts, i) => (
          <MetaLine
            // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional
            key={i}
            parts={parts}
            highlight={highlight}
            wrap={metaWraps}
          />
        ))}
      </View>
    </>
  );
  const style = [
    styles.row,
    { minHeight: tall ? size.listThreeLine : size.listTwoLine },
    { backgroundColor: colors.surface },
  ];
  const deleteAction = {
    accessibilityActions: onDelete
      ? [{ name: "delete", label: C.remove }]
      : undefined,
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === "delete") onDelete?.();
    },
  };
  // A row that opens nothing is a plain view: a disabled Pressable would be
  // read as _désactivé_ by TalkBack.
  if (!onPress)
    return (
      <View
        accessible
        accessibilityLabel={text.spoken}
        {...deleteAction}
        testID={testID}
        style={style}
      >
        {content}
      </View>
    );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={text.spoken}
      {...deleteAction}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      testID={testID}
      style={style}
    >
      {content}
    </Pressable>
  );
}

function MetaLine({
  parts,
  highlight,
  wrap,
}: {
  parts: MetaPart[];
  highlight?: Highlighter;
  wrap: boolean;
}) {
  const { colors } = useTheme();
  const body = [textStyle("bodyMedium"), { color: colors.onSurfaceVariant }];
  return (
    <View style={[styles.meta, wrap ? styles.metaWrap : null]}>
      {parts.map((p, i) => {
        const last = i === parts.length - 1;
        const words = last ? p.text : `${p.text},`;
        const icon = p.icon ? (
          <Icon
            name={p.icon}
            size={size.iconInline}
            color={p.tone === "error" ? colors.error : colors.onSurfaceVariant}
          />
        ) : null;
        // The marked part is the words without the joining comma.
        const ranges = highlight?.(p.text);
        return (
          <Fragment key={`${p.icon}-${p.text}`}>
            {p.iconFirst ? icon : null}
            <Marked
              text={words}
              ranges={ranges}
              wrap={wrap}
              style={[body, styles.metaText]}
            />
            {p.iconFirst ? null : icon}
          </Fragment>
        );
      })}
    </View>
  );
}

/** Text with the highlighter behind `ranges` (search matches only). */
function Marked({
  text,
  ranges,
  wrap,
  style,
}: {
  text: string;
  ranges?: [number, number][];
  wrap: boolean;
  style: React.ComponentProps<typeof Text>["style"];
}) {
  const { pocket } = useTheme();
  const lines = wrap ? undefined : 1;
  if (!ranges || ranges.length === 0)
    return (
      <Text numberOfLines={lines} style={style}>
        {text}
      </Text>
    );
  const pieces: React.ReactNode[] = [];
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) pieces.push(text.slice(at, start));
    pieces.push(
      <Text
        key={start}
        style={{
          backgroundColor: pocket.highlight,
          color: pocket.onHighlight,
          // Weight +100 on a match (pocket-components § Transaction row).
          fontFamily: "PocketText-Medium",
        }}
      >
        {text.slice(start, end)}
      </Text>,
    );
    at = end;
  }
  if (at < text.length) pieces.push(text.slice(at));
  return (
    <Text numberOfLines={lines} style={style}>
      {pieces}
    </Text>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[4],
    paddingHorizontal: space[4],
    paddingVertical: space[3],
  },
  body: { flex: 1, minWidth: 0 },
  top: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  primary: { flex: 1 },
  amountMark: { borderRadius: space.half },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "nowrap",
    gap: space[1],
  },
  metaWrap: { flexWrap: "wrap" },
  metaText: { flexShrink: 1 },
});
