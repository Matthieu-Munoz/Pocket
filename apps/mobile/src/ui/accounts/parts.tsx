// Setup and archive rows use the same balance column. Nested pockets
// start at the account name and keep their target and pending lines.
import type { PotTileView } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, { Rect } from "react-native-svg";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor } from "../motion";
import { MoneyInText } from "../pocket/MoneyInText";
import { CrossFade } from "../system/CrossFade";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import { RingPressable } from "../system/RingPressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  type AccountItem,
  type AvatarLook,
  POT_TILE_TONES,
  type PotItem,
  toneColor,
  type UnassignedRow,
} from "./comptes-model";

const BAR = size.progressBar;
const SPRING = springFor(motion.standard.spatialDefault);
/** 1.5dp dashed `pocket.pencilLine` (dash 4, gap 3): pending. */
const DASH = { width: size.strokeObject, array: "4 3" } as const;
/**
 * dp at 100 %: a name's long word (_générale_, _restaurant_) in a 16sp role.
 * Below 130 % a row's name keeps this width × the font scale; the amount
 * wraps under it when both don't fit (`styles.split`).
 */
const NAME_MIN = 88;

/**
 * A row's name (or its first part) beside its amount. From 130 % the name
 * takes the whole line, so the amount stacks under it (03-typography §
 * Scaling). Below that, keep at least a word's width.
 */
export function useNameMin(): ViewStyle {
  const { fontScale } = useWindowDimensions();
  if (stacksAt(fontScale)) return { minWidth: "100%" };
  return { minWidth: NAME_MIN * fontScale };
}

function useRipple() {
  const theme = useTheme();
  return {
    android_ripple: {
      color: withOpacity(theme.colors.onSurface, motion.stateLayer.pressed),
    },
  };
}

/** Text holding an amount, its thousands separators widened (03-typography § Money). */
export function Money({
  text,
  style,
}: {
  text: string;
  style: StyleProp<TextStyle>;
}) {
  return <MoneyInText style={style}>{text}</MoneyInText>;
}

// ---- avatars ----

/** A pot: the brand pocket proportion on its group's fill (decorative). */
export function PotAvatar({
  look,
  box = size.avatar,
}: {
  look: Extract<AvatarLook, { kind: "pot" }>;
  box?: number;
}) {
  const theme = useTheme();
  const g = look.color ? theme.group(look.color) : null;
  const icon = box >= size.avatar ? size.icon : size.iconInline;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: box, height: box }}
    >
      <PocketShape
        tone={look.color ?? "object"}
        fill={g ? g.fill : theme.colors.secondaryContainer}
        style={[styles.avatarShape, { width: box, height: box }]}
      >
        <Icon
          name={look.icon as SymbolName}
          size={icon}
          color={g ? g.onFill : theme.colors.onSecondaryContainer}
        />
      </PocketShape>
    </View>
  );
}

/** An account: a `secondaryContainer` circle with its type's icon (decorative). */
export function AccountAvatar({
  icon,
  box = size.avatar,
}: {
  icon: string;
  box?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        { width: box, height: box, backgroundColor: colors.secondaryContainer },
      ]}
    >
      <Icon
        name={icon as SymbolName}
        size={box >= size.avatar ? size.icon : size.iconInline}
        color={colors.onSecondaryContainer}
      />
    </View>
  );
}

// ---- bars ----

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  return [width, (e) => setWidth(Math.round(e.nativeEvent.layout.width))];
}

/**
 * A length that moves on the standard spring (instant under reduced motion).
 * Before its track is `laidOut` it has none to move from: a bar doesn't grow
 * as its screen arrives (motion round, M3).
 */
function useSpringWidth(target: number, laidOut: boolean) {
  const reduced = useReducedMotion();
  const w = useSharedValue(target);
  const drawn = useRef(laidOut);
  useEffect(() => {
    w.value = reduced || !drawn.current ? target : withSpring(target, SPRING);
    drawn.current = laidOut;
  }, [target, laidOut, reduced, w]);
  return useAnimatedStyle(() => ({ width: w.value }));
}

/**
 * A pot's target bar: the group accent to the available part, the owed part
 * as a dashed `pencilLine` segment after it, the track to the target.
 */
export function PotBar({
  bar,
  accent,
}: {
  bar: NonNullable<PotTileView["bar"]>;
  accent: string;
}) {
  const theme = useTheme();
  const [width, onLayout] = useWidth();
  const scale = bar.track > 0 ? width / bar.track : 0;
  const fill = Math.round(bar.fill * scale);
  const owed = Math.round(bar.owed * scale);
  const fillStyle = useSpringWidth(fill, width > 0);
  return (
    <View
      onLayout={onLayout}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.track,
        { backgroundColor: theme.colors.surfaceContainerHigh },
      ]}
    >
      <Animated.View
        style={[styles.fill, { backgroundColor: accent }, fillStyle]}
      />
      {owed > 0 ? (
        <View style={[styles.owed, { left: fill, width: owed }]}>
          <Svg width={owed} height={BAR}>
            <Rect
              x={DASH.width / 2}
              y={DASH.width / 2}
              width={Math.max(0, owed - DASH.width)}
              height={BAR - DASH.width}
              rx={(BAR - DASH.width) / 2}
              fill="none"
              stroke={theme.pocket.pencilLine}
              strokeWidth={DASH.width}
              strokeDasharray={DASH.array}
            />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

// ---- rows ----

/** Setup's savings header or an archived account with a separate action. */
export function AccountRowItem({
  item,
  action,
  muted,
  header = false,
  onPress,
  hint,
}: {
  item: Pick<AccountItem, "view" | "icon">;
  /**
   * The archived list's _Désarchiver_, under the row's text and a stop of its
   * own: the balance stays last in its row (audit X2).
   */
  action?: ReactNode;
  /** Archived: name and balance `onSurfaceVariant`. */
  muted?: boolean;
  /** Not pressable: the header of the pots under it (setup step 3). */
  header?: boolean;
  /** An archived account opens its operations. */
  onPress?: (() => void) | undefined;
  hint?: string;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  const { view } = item;
  const main = muted ? theme.colors.onSurfaceVariant : theme.colors.onSurface;
  const nameMin = useNameMin();
  const content = (
    <>
      <AccountAvatar icon={item.icon} />
      <View style={styles.rowText}>
        <View style={styles.split}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.splitName,
              nameMin,
              { color: main },
            ]}
          >
            {view.name}
          </Text>
          <Money
            text={view.balance}
            style={[
              // The account outweighs its nested pots (audit question 12).
              amountTextStyle("title", "real"),
              { color: muted ? main : theme.pocket.ink },
            ]}
          />
        </View>
        {/* No meta line when it would only repeat the name (S8). */}
        {view.meta ? (
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: theme.colors.onSurfaceVariant },
            ]}
          >
            {view.meta}
          </Text>
        ) : null}
      </View>
    </>
  );
  return (
    <View style={styles.row}>
      {onPress ? (
        <RingPressable
          ring={{ radius: 0, inside: true }}
          accessible
          accessibilityRole="button"
          accessibilityLabel={view.spoken}
          accessibilityHint={hint}
          onPress={onPress}
          {...ripple}
          style={styles.rowInner}
        >
          {content}
        </RingPressable>
      ) : (
        <View
          accessible
          accessibilityRole={header ? "header" : undefined}
          accessibilityLabel={view.spoken}
          style={styles.rowInner}
        >
          {content}
        </View>
      )}
      {action ? <View style={styles.rowAction}>{action}</View> : null}
    </View>
  );
}

/**
 * Where a nested row starts: the account name's edge (the row's padding, the
 * account avatar and the gap after it).
 */
export const NEST_INDENT = space[4] + size.avatar + space[4];

/** One editable pocket under the savings account in setup. */
export function PotRowItem({
  item,
  onPress,
  hint,
}: {
  item: Pick<PotItem, "view" | "avatar" | "spoken">;
  onPress: () => void;
  hint?: string;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  const { view } = item;
  const accent = item.avatar.color
    ? theme.group(item.avatar.color).accent
    : theme.colors.primary;
  const nameMin = useNameMin();
  const pendingColor = toneColor(theme, POT_TILE_TONES.pending);
  const small = textStyle("bodySmall");
  return (
    <RingPressable
      ring={{ radius: 0, inside: true }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={item.spoken}
      accessibilityHint={hint}
      onPress={onPress}
      {...ripple}
      style={styles.nested}
    >
      <PotAvatar look={item.avatar} />
      <View style={[styles.rowText, styles.nestedBody]}>
        <View style={styles.split}>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.splitName,
              nameMin,
              { color: theme.colors.onSurface },
            ]}
          >
            {view.name}
          </Text>
          <CrossFade value={view.balance} align="end">
            <Money
              text={view.balance}
              style={[
                amountTextStyle("body", "real"),
                { color: theme.pocket.ink },
              ]}
            />
          </CrossFade>
        </View>
        {view.bar ? (
          <View style={styles.nestedBar}>
            <PotBar bar={view.bar} accent={accent} />
          </View>
        ) : null}
        {view.target ? (
          <Money
            text={view.target}
            style={[small, { color: theme.colors.onSurface }]}
          />
        ) : null}
        {view.projection ? (
          <Money
            text={view.projection.text}
            style={[
              small,
              {
                color:
                  view.projection.tone === "ink"
                    ? theme.pocket.ink
                    : theme.pocket.pencil,
              },
            ]}
          />
        ) : null}
        {view.pending ? (
          <View style={styles.pendingLine}>
            <Icon name="pending" size={size.iconInline} color={pendingColor} />
            <Money
              text={view.pending}
              style={[small, styles.grow, { color: pendingColor }]}
            />
          </View>
        ) : null}
      </View>
    </RingPressable>
  );
}

/**
 * _Sans poche_, the last nested row when the account holds money outside
 * its pots: ink, no avatar, at the pot names' edge, so the rows visibly add
 * up to the account's balance. Read-only, one focus stop.
 */
export function UnassignedRowItem({
  row,
  live = false,
}: {
  row: Pick<UnassignedRow, "label" | "balance" | "spoken">;
  /** The over sentence is a polite live region (setup step 3, MP-P4). */
  live?: boolean;
}) {
  const theme = useTheme();
  const nameMin = useNameMin();
  if (row.balance === null)
    // Pots over the balance: a sentence, nothing on the amount column.
    return (
      <View
        accessible
        accessibilityLabel={row.spoken}
        accessibilityLiveRegion={live ? "polite" : "none"}
        style={styles.unassigned}
      >
        <Money
          text={row.label}
          style={[textStyle("bodyMedium"), { color: theme.pocket.ink }]}
        />
      </View>
    );
  return (
    <View accessible accessibilityLabel={row.spoken} style={styles.unassigned}>
      <View style={styles.split}>
        <Text
          style={[
            textStyle("bodyLarge"),
            styles.splitName,
            nameMin,
            { color: theme.pocket.ink },
          ]}
        >
          {row.label}
        </Text>
        <CrossFade value={row.balance} align="end">
          <Money
            text={row.balance}
            style={[
              amountTextStyle("body", "real"),
              { color: theme.pocket.ink },
            ]}
          />
        </CrossFade>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  avatarShape: { alignItems: "center", justifyContent: "center" },
  circle: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
  track: {
    height: BAR,
    borderRadius: corner.full,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: corner.full },
  owed: { position: "absolute", top: 0, height: BAR },
  row: { minHeight: size.listTwoLine },
  rowInner: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[4],
  },
  // Its label on the name's edge: the button's own 16 before it.
  rowAction: { alignItems: "flex-start", paddingStart: NEST_INDENT - space[4] },
  rowText: { flex: 1, minWidth: 0 },
  // A name beside its amount (or a row's first part beside its trailing
  // one). From 130 % the name takes the whole line and the amount stacks
  // under it; below, the name keeps a word's width (`useNameMin`: `NAME_MIN`
  // × font scale) and the amount moves under it only when both don't fit,
  // instead of squeezing the name to a few letters a line (money is never
  // ellipsized; 10-accessibility § Text size and zoom).
  split: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    columnGap: space[2],
  },
  splitName: { flexGrow: 1, flexShrink: 1, flexBasis: 0, maxWidth: "100%" },
  grow: { flex: 1, minWidth: 0 },
  // A pot under its account: from the account name's edge, as list rows.
  nested: {
    flexDirection: "row",
    alignItems: "flex-start",
    minHeight: size.listOneLine,
    paddingStart: NEST_INDENT,
    paddingEnd: space[4],
    paddingVertical: space[2],
    gap: space[4],
  },
  nestedBody: { gap: space[1] },
  nestedBar: { paddingVertical: space[1] },
  // _Sans poche_: no avatar, at the pot names' edge.
  unassigned: {
    minHeight: size.listOneLine,
    justifyContent: "center",
    paddingStart: NEST_INDENT + size.avatar + space[4],
    paddingEnd: space[4],
    paddingVertical: space[2],
  },
  pendingLine: { flexDirection: "row", alignItems: "center", gap: space[2] },
});

/** A name beside its amount, the amount wrapping under it (`useNameMin`). */
export const splitStyles = { split: styles.split, name: styles.splitName };
