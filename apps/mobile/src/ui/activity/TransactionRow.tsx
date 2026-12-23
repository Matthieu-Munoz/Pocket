// One operation in a list (pocket-components § Transaction row): avatar, the
// line (or _Hors plan_, _Virement vers …_), the second line with its meta
// words and their 18dp icons, an optional third line for an account that
// isn't the line's default, and the amount in ink (a transfer's in
// on-surface-variant). One focus stop, read as `RowText.spoken`; the custom
// action _Supprimer_ deletes without the swipe (R30). Search matches get the
// highlighter behind the matched characters, the whole amount when the
// amount matched. In a detail's history (`wrap`) the lines wrap instead of
// being ellipsized; elsewhere a meta takes a second line before it is cut
// (V4). From 130 % text everything wraps everywhere and the amount goes
// under the title, neither cut (G-32).
import { corner, motion, size, space } from "@pocket/tokens";
import { Fragment } from "react";
import {
  type AccessibilityActionEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { stacksAt } from "../font-scale";
import { textFamily, textStyle } from "../fonts";
import { MoneyText, widenSeparators } from "../pocket/MoneyText";
import { CrossFade } from "../system/CrossFade";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { ActivityAvatar } from "./ActivityAvatar";
import { ACTIVITY_COPY as C } from "./copy";
import type { MetaPart, RowText } from "./days";
import { ReturnTint } from "./ReturnTint";

/** Highlight ranges for a text (search), or none. */
export type Highlighter = (text: string) => [number, number][];

export type TransactionRowProps = {
  text: RowText;
  board?: boolean;
  returned?: object | null;
  /** Opens the transaction; none for a row that only informs (a deletion in the sync sheet). */
  onPress?: () => void;
  /** The TalkBack action _Supprimer_ (and the swipe, around this row). */
  onDelete?: () => void;
  /** The row held, or TalkBack's _Plus d’actions_: the operation's menu. */
  onMore?: () => void;
  highlight?: Highlighter;
  /** The amount matched the search: highlighted whole. */
  amountMatch?: boolean;
  /** Lines wrap, never ellipsized (an account's or pot's _Historique_). Default: the title on one line, a meta on two at most. */
  wrap?: boolean;
  testID?: string;
};

export function TransactionRow({
  text,
  onPress,
  onDelete,
  onMore,
  highlight,
  amountMatch = false,
  wrap = false,
  board = false,
  returned,
  testID,
}: TransactionRowProps) {
  const theme = useTheme();
  const { colors, pocket } = theme;
  const tall = text.lines.length > 1;
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  const whole = board || wrap || stacked;
  const amount = (
    <View
      style={[
        stacked ? styles.amountStacked : null,
        amountMatch
          ? [styles.amountMark, { backgroundColor: pocket.highlight }]
          : null,
      ]}
    >
      <CrossFade value={text.amount.cents} align={stacked ? "start" : "end"}>
        <MoneyText
          cents={text.amount.cents}
          kind="real"
          amountStyle="body"
          strong={!text.amount.neutral}
          sign={text.amount.sign}
          style={
            amountMatch
              ? { color: pocket.onHighlight }
              : text.amount.neutral
                ? { color: colors.onSurfaceVariant }
                : null
          }
        />
      </CrossFade>
    </View>
  );
  const content = (
    <>
      {returned ? <ReturnTint event={returned} /> : null}
      <ActivityAvatar avatar={text.avatar} tile={board} />
      <View style={styles.body}>
        <View style={stacked ? styles.topStacked : styles.top}>
          <Marked
            text={text.primary}
            ranges={highlight?.(text.primary)}
            lines={whole ? undefined : 1}
            style={[
              textStyle("bodyLarge"),
              stacked ? null : styles.primary,
              { color: colors.onSurface },
            ]}
          />
          {!board && !stacked ? amount : null}
        </View>
        {text.lines.map((parts, i) => (
          <MetaLine
            // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional
            key={i}
            parts={parts}
            highlight={highlight}
            lines={whole ? undefined : META_LINES}
          />
        ))}
        {/* activity.md:48: from 130 %, the amount below the texts. */}
        {stacked ? amount : null}
      </View>
      {board && !stacked ? amount : null}
    </>
  );
  const style = [
    styles.row,
    { minHeight: tall ? size.listThreeLine : size.listTwoLine },
    { backgroundColor: colors.surface },
    board
      ? {
          minHeight: size.listOneLine,
          paddingVertical: space["1half"],
          gap: space[3],
          alignItems: "center" as const,
        }
      : null,
  ];
  const rowActions = {
    accessibilityActions:
      onDelete || onMore
        ? [
            ...(onMore ? [{ name: "more", label: C.moreActions }] : []),
            ...(onDelete ? [{ name: "delete", label: C.remove }] : []),
          ]
        : undefined,
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      if (e.nativeEvent.actionName === "delete") onDelete?.();
      if (e.nativeEvent.actionName === "more") onMore?.();
    },
  };
  // A row that opens nothing is a plain view: a disabled Pressable would be
  // read as _désactivé_ by TalkBack.
  if (!onPress)
    return (
      <View
        accessible
        accessibilityLabel={text.spoken}
        {...rowActions}
        testID={testID}
        style={style}
      >
        {content}
      </View>
    );
  return (
    <RingPressable
      ring={{ radius: corner.small, inside: true }}
      onPress={onPress}
      onLongPress={onMore}
      accessibilityRole="button"
      accessibilityLabel={text.spoken}
      {...rowActions}
      android_ripple={{
        color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
      }}
      testID={testID}
      style={style}
    >
      {content}
    </RingPressable>
  );
}

/** A meta's words take a second line before they are cut (audit V4). */
const META_LINES = 2;

function MetaLine({
  parts,
  highlight,
  lines,
}: {
  parts: MetaPart[];
  highlight?: Highlighter;
  /** The most lines a part takes; none: as many as it needs. */
  lines?: number;
}) {
  const { colors } = useTheme();
  const body = [textStyle("bodyMedium"), { color: colors.onSurfaceVariant }];
  return (
    <View style={styles.meta}>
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
              lines={lines}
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
  lines,
  style,
}: {
  text: string;
  ranges?: [number, number][];
  lines?: number;
  style: React.ComponentProps<typeof Text>["style"];
}) {
  const { pocket } = useTheme();
  if (!ranges || ranges.length === 0)
    return (
      <Text numberOfLines={lines} style={style}>
        {widenSeparators(text, style)}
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
          fontFamily: textFamily(500),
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
  topStacked: { flexDirection: "column", alignItems: "flex-start" },
  primary: { flex: 1 },
  amountMark: { borderRadius: space.half },
  amountStacked: { alignSelf: "flex-start" },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: space[1],
  },
  metaText: { flexShrink: 1 },
});
