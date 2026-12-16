// Comptes' pieces (pocket-components § Avatars, § Account row and its nested
// pots, § Loan row, § Pending transfer row, § Instalment progress): drawn
// from the views `@pocket/shared` words (`ui/accounts.ts`). Real amounts are
// ink, planned and pending ones pencil; no colour carries a judgement; money
// is never ellipsized (rows grow), its thousands separators widened
// (`widenSeparators`, 03-typography § Money).
import type { Id, InstalmentView, PotTileView } from "@pocket/shared";
import { corner, motion, size, space } from "@pocket/tokens";
import { type ReactNode, useEffect, useState } from "react";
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
  FadeIn,
  LinearTransition,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, Line, Pattern, Rect } from "react-native-svg";
import { DayHeader } from "../activity/DayHeader";
import { SwipeAction } from "../activity/SwipeRow";
import { TransactionRow } from "../activity/TransactionRow";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { springFor, springLayout } from "../motion";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import { Pressable } from "../system/Pressable";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import {
  type AccountItem,
  type AvatarLook,
  type LoanItem,
  type PendingItem,
  POT_TILE_TONES,
  type PotItem,
  toneColor,
  type UnassignedRow,
} from "./comptes-model";
import type { HistoryDay } from "./detail-model";
import { StarButton, type useStar } from "./StarButton";

const BAR = size.progressBar;
const SPRING = springFor(motion.standard.spatialDefault);
/** 1.5dp dashed `pocket.pencilLine` (dash 4, gap 3): pending. */
const DASH = { width: 1.5, array: "4 3" } as const;
/**
 * dp at 100 %: a name's long word (_générale_, _restaurant_) in a 16sp role.
 * Below 130 % a row's name keeps this width × the font scale; the amount
 * wraps under it when both don't fit (`styles.split`).
 */
const NAME_MIN = 88;

/**
 * A row's name (or its first part) beside its amount. From 130 % the name
 * takes the whole line, so the amount stacks under it (03-typography §
 * Scaling, as Plan's line rows); below, a word's width at least. `amount:
 * false` for a part that isn't an amount (a pending row's age beside _C’est
 * fait_): the word's width at every size.
 */
export function useNameMin({
  amount = true,
}: {
  amount?: boolean;
} = {}): ViewStyle {
  const { fontScale } = useWindowDimensions();
  if (amount && stacksAt(fontScale)) return { minWidth: "100%" };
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
  return <Text style={style}>{widenSeparators(text, style)}</Text>;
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

/** `box`: `size.avatarDense` for a pending row's source and destination. */
export function SourceAvatar({
  look,
  box,
}: {
  look: AvatarLook;
  box?: number;
}) {
  return look.kind === "pot" ? (
    <PotAvatar look={look} box={box} />
  ) : (
    <AccountAvatar icon={look.icon} box={box} />
  );
}

// ---- section title ----

/** _Virements à faire_, _Comptes_, _Poches_, _Prêts_ (titleMedium, h2). */
export function SectionTitle({
  children,
  onLayout,
  count,
}: {
  children: ReactNode;
  onLayout?: (e: LayoutChangeEvent) => void;
  /** A plain number at the title's end (_Virements à faire_), `bodySmall` `onSurfaceVariant`. */
  count?: number;
}) {
  const { colors } = useTheme();
  if (count === undefined) {
    return (
      <Text
        accessibilityRole="header"
        onLayout={onLayout}
        style={[
          textStyle("titleMedium"),
          styles.sectionTitle,
          { color: colors.onSurface },
        ]}
      >
        {children}
      </Text>
    );
  }
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={
        typeof children === "string" ? `${children}, ${count}` : undefined
      }
      onLayout={onLayout}
      style={[styles.sectionTitle, styles.sectionCount]}
    >
      <Text
        style={[
          textStyle("titleMedium"),
          styles.grow,
          { color: colors.onSurface },
        ]}
      >
        {children}
      </Text>
      <Text
        style={[textStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
      >
        {count}
      </Text>
    </View>
  );
}

/**
 * A section's add (_Ajouter un compte_, _Créer une poche_), at the start, in
 * the quiet style of Plan's _Ajouter une ligne_ (audit X5). Its full-width wrapper stays a native view (`collapsable={false}`):
 * Android orders a parent's children for TalkBack by their place on screen,
 * and the button alone, inset and overlapping the next section's title by a
 * rounded pixel, was read after that title (_Prêts_, then _Créer une poche_).
 */
export function SectionButton({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon?: SymbolName;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <View collapsable={false} style={styles.sectionButton}>
      <Button
        variant="text"
        tone="muted"
        label={label}
        icon={icon}
        disabled={disabled}
        onPress={onPress}
      />
    </View>
  );
}

// ---- bars ----

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  return [width, (e) => setWidth(Math.round(e.nativeEvent.layout.width))];
}

/** A length that moves on the standard spring (instant under reduced motion). */
function useSpringWidth(target: number) {
  const reduced = useReducedMotion();
  const w = useSharedValue(target);
  useEffect(() => {
    w.value = reduced ? target : withSpring(target, SPRING);
  }, [target, reduced, w]);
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
  const fillStyle = useSpringWidth(fill);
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

/** A loan's payments made ÷ total (Line progress geometry, the group accent). */
export function CountBar({
  made,
  total,
  accent,
}: {
  made: number;
  total: number;
  accent: string;
}) {
  const theme = useTheme();
  const [width, onLayout] = useWidth();
  const fillStyle = useSpringWidth(
    total > 0 ? Math.round((Math.min(made, total) / total) * width) : 0,
  );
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
    </View>
  );
}

/**
 * Instalment progress: a segment per payment up to 12 (2dp gaps): paid in
 * the group accent, to pay hatched pencil, the next one due this month
 * outlined dashed; above 12, a continuous bar.
 */
export function InstalmentBar({
  bar,
  accent,
}: {
  bar: NonNullable<InstalmentView["bar"]>;
  accent: string;
}) {
  const theme = useTheme();
  const [width, onLayout] = useWidth();
  if (bar.kind === "continuous")
    return <CountBar made={bar.made} total={bar.count} accent={accent} />;
  const n = bar.segments.length;
  const gap = 2;
  const seg = n > 0 ? Math.max(0, (width - gap * (n - 1)) / n) : 0;
  return (
    <View
      onLayout={onLayout}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={styles.segments}
    >
      {width > 0 ? (
        <Svg width={width} height={BAR}>
          <Defs>
            <Pattern
              id="hatch"
              patternUnits="userSpaceOnUse"
              width={4}
              height={4}
              patternTransform="rotate(45)"
            >
              <Rect
                width={4}
                height={4}
                fill={theme.colors.surfaceContainerHigh}
              />
              <Line
                x1={0}
                y1={0}
                x2={0}
                y2={4}
                stroke={theme.pocket.pencilHatch}
                strokeWidth={1.5}
              />
            </Pattern>
          </Defs>
          {bar.segments.map((s, i) => {
            const x = i * (seg + gap);
            return s.due ? (
              <Rect
                key={s.month}
                x={x + DASH.width / 2}
                y={DASH.width / 2}
                width={Math.max(0, seg - DASH.width)}
                height={BAR - DASH.width}
                rx={(BAR - DASH.width) / 2}
                fill="url(#hatch)"
                stroke={theme.pocket.pencilLine}
                strokeWidth={DASH.width}
                strokeDasharray={DASH.array}
              />
            ) : (
              <Rect
                key={s.month}
                x={x}
                y={0}
                width={seg}
                height={BAR}
                rx={BAR / 2}
                fill={s.state === "paid" ? accent : "url(#hatch)"}
              />
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}

// ---- rows ----

/**
 * An account in Comptes (72dp, two lines): name, meta, balance in ink,
 * `amount.title`, heavier than its nested pots' `amount.body` (audit
 * question 12).
 */
export function AccountRowItem({
  item,
  onPress,
  action,
  muted,
  header = false,
  star,
}: {
  /** _À l’accueil_, before the balance; TalkBack has it as the row's action. */
  star?: ReturnType<typeof useStar>;
  item: Pick<AccountItem, "view" | "icon">;
  onPress?: () => void;
  /**
   * The archived list's _Désarchiver_, under the row's text and a stop of its
   * own: the balance stays last in its row (audit X2).
   */
  action?: ReactNode;
  /** Archived: name and balance `onSurfaceVariant`. */
  muted?: boolean;
  /** Not pressable: the header of the pots under it (setup step 3). */
  header?: boolean;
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
          {star ? (
            <View style={styles.rowStar}>
              <StarButton star={star} style={styles.rowStarTarget} />
            </View>
          ) : null}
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
  if (!onPress)
    return (
      <View style={styles.row}>
        <View
          accessible
          accessibilityRole={header ? "header" : undefined}
          accessibilityLabel={view.spoken}
          style={styles.rowInner}
        >
          {content}
        </View>
        {action ? <View style={styles.rowAction}>{action}</View> : null}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      accessibilityActions={
        star ? [{ name: "toggleHome", label: star.label }] : undefined
      }
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "toggleHome") star?.toggle();
      }}
      onPress={onPress}
      {...ripple}
      style={[styles.row, styles.rowInner]}
    >
      {content}
    </Pressable>
  );
}

/**
 * Where a nested row starts: the account name's edge (the row's padding, the
 * account avatar and the gap after it).
 */
export const NEST_INDENT = space[4] + size.avatar + space[4];

/**
 * A pot nested under the account that holds it (pocket-components § Account
 * row, Nested pots; accounts.md § Android layout, audit A1): indented to the
 * account name's edge, the pocket avatar on its group's fill, the name
 * `bodyLarge` and the balance in the account's `amount.body` ink on the same
 * amount column; under the name, one step smaller (`bodySmall`), the pot
 * tile's target bar, target line, projection (pencil) and _à reprendre_
 * line, the ones that apply. A row, not a card: the account is the total.
 * One focus stop saying its account; the pending line is the custom action
 * _Voir le virement à faire_, never a nested button.
 */
export function PotRowItem({
  item,
  onPress,
  onShowPending,
  hint,
}: {
  item: Pick<PotItem, "view" | "avatar" | "spoken">;
  onPress: () => void;
  /** The row's custom action _Voir le virement à faire_. */
  onShowPending?: () => void;
  /** What a tap does, when it isn't the pot detail (setup: _Modifier la poche_). */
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
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={item.spoken}
      accessibilityHint={hint}
      accessibilityActions={
        view.pendingAction && onShowPending
          ? [{ name: "pending", label: view.pendingAction }]
          : undefined
      }
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "pending") onShowPending?.();
      }}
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
          <Money
            text={view.balance}
            style={[
              amountTextStyle("body", "real"),
              { color: theme.pocket.ink },
            ]}
          />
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
    </Pressable>
  );
}

/**
 * _Non attribué_, the last nested row when the account holds money outside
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
        <Money
          text={row.balance}
          style={[amountTextStyle("body", "real"), { color: theme.pocket.ink }]}
        />
      </View>
    </View>
  );
}

/** A loan (Loan row) or an instalment purchase (Instalment progress, full). */
export function LoanRowItem({
  item,
  onPress,
}: {
  item: LoanItem;
  onPress: () => void;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  const muted = theme.colors.onSurfaceVariant;
  const nameMin = useNameMin();
  const accent = item.accent
    ? theme.group(item.accent).accent
    : theme.colors.primary;
  if (item.kind === "instalment") {
    const v = item.view;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={v.spoken}
        onPress={onPress}
        {...ripple}
        style={[styles.row, styles.rowInner]}
      >
        <AccountAvatar icon="request_quote" />
        <View style={[styles.rowText, styles.loanBody]}>
          <Text
            style={[textStyle("bodyLarge"), { color: theme.colors.onSurface }]}
          >
            {v.title}
          </Text>
          {v.bar ? <InstalmentBar bar={v.bar} accent={accent} /> : null}
          <View style={styles.split}>
            <Money
              text={v.paid}
              style={[
                textStyle("bodyMedium"),
                styles.splitName,
                nameMin,
                { color: theme.pocket.ink },
              ]}
            />
            {v.toPay ? (
              <Money
                text={v.toPay}
                style={[
                  textStyle("bodyMedium"),
                  { color: theme.pocket.pencil },
                ]}
              />
            ) : null}
          </View>
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {v.last}
          </Text>
        </View>
      </Pressable>
    );
  }
  const v = item.view;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={v.spoken}
      onPress={onPress}
      {...ripple}
      style={[styles.row, styles.rowInner]}
    >
      <AccountAvatar icon="request_quote" />
      <View style={[styles.rowText, styles.loanBody]}>
        <View style={styles.split}>
          <View style={[styles.splitName, nameMin]}>
            <Text
              style={[
                textStyle("bodyLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {v.name}
            </Text>
            {v.meta ? (
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color: theme.pocket.pencil },
                ]}
              >
                {v.meta}
              </Text>
            ) : null}
          </View>
          <View style={styles.trailingAmount}>
            <Text style={[textStyle("bodySmall"), { color: muted }]}>
              {v.remainingLabel}
            </Text>
            <Money
              text={v.remaining}
              style={[
                amountTextStyle("body", "real"),
                { color: theme.pocket.ink },
              ]}
            />
          </View>
        </View>
        {v.bar ? (
          <CountBar made={v.bar.made} total={v.bar.total} accent={accent} />
        ) : null}
        {v.count ? (
          <Text style={[textStyle("bodySmall"), { color: muted }]}>
            {v.count}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * A _virement à faire_ (Pending transfer row; owner round 2, item 9): dashed
 * outline and pencil amount until _C’est fait_, which turns both solid and
 * ink (`confirming`), then the row collapses as it leaves the list. Line 1
 * the source's avatar → the destination's and the amount (`amount.title`);
 * line 2 the direction as title; line 3 why and since when; line 4 _Ignorer_
 * (muted text button) and _C’est fait_ (tonal, `check`). A swipe to the left
 * is _Ignorer_ too, on a neutral panel (Activity's `SwipeAction`), offline
 * too (a command on the local store).
 */
export function PendingRow({
  item,
  busy = false,
  confirming,
  onDone,
  onIgnore,
  onOpen,
}: {
  item: PendingItem;
  busy?: boolean;
  confirming: boolean;
  onDone: () => void;
  onIgnore: () => void;
  onOpen: () => void;
}) {
  const reduced = useReducedMotion();
  // An exiting view floats over the balances when the whole pending
  // section disappears. Fade inside the retained slot instead. Ignore
  // already has its own exit in SwipeAction.
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = confirming
      ? withDelay(
          motion.web.effectsDefault.duration,
          withTiming(0, {
            duration: motion.web.exit.duration,
            reduceMotion: ReduceMotion.Never,
          }),
          ReduceMotion.Never,
        )
      : 1;
    return () => {
      opacity.value = 1;
    };
  }, [confirming, opacity]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      layout={
        reduced
          ? undefined
          : springLayout(LinearTransition, motion.standard.spatialDefault)
      }
      pointerEvents={busy ? "none" : "auto"}
      importantForAccessibility={busy ? "no-hide-descendants" : "auto"}
      style={[styles.pendingOuter, fade]}
    >
      <SwipeAction
        onAction={onIgnore}
        enabled={!busy && !confirming}
        // The faded card would otherwise expose the hidden Ignore action.
        panel={
          confirming
            ? null
            : {
                tone: "neutral",
                icon: "do_not_disturb_on",
                label: item.view.ignoreLabel,
              }
        }
      >
        {(remove) => (
          <PendingCard
            item={item}
            confirming={confirming}
            onDone={onDone}
            // It leaves as the swipe does.
            onIgnore={remove}
            onOpen={onOpen}
          />
        )}
      </SwipeAction>
    </Animated.View>
  );
}

function PendingCard({
  item,
  confirming,
  onDone,
  onIgnore,
  onOpen,
}: {
  item: PendingItem;
  confirming: boolean;
  onDone: () => void;
  onIgnore: () => void;
  onOpen: () => void;
}) {
  const theme = useTheme();
  const ripple = useRipple();
  const { view } = item;
  const muted = theme.colors.onSurfaceVariant;
  const [box, onLayout] = useBox();
  return (
    <Pressable
      accessible
      accessibilityRole="button"
      accessibilityLabel={view.spoken}
      accessibilityActions={[
        { name: "done", label: view.doneLabel },
        { name: "ignore", label: view.ignoreLabel },
      ]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "done") onDone();
        if (e.nativeEvent.actionName === "ignore") onIgnore();
      }}
      onPress={onOpen}
      onLayout={onLayout}
      {...ripple}
      // The page's background, so the swipe's panel shows only beside it.
      style={[styles.pending, { backgroundColor: theme.colors.surface }]}
    >
      <PendingOutline box={box} radius={corner.medium} solid={confirming} />
      <View style={[styles.split, styles.pendingHead]}>
        <View style={styles.pendingPath}>
          <SourceAvatar look={item.avatar} box={size.avatarDense} />
          <Icon name="arrow_forward" size={size.iconInline} color={muted} />
          <SourceAvatar look={item.target} box={size.avatarDense} />
        </View>
        {confirming ? (
          <Animated.Text
            entering={FadeIn.duration(
              motion.web.effectsDefault.duration,
            ).withInitialValues({ opacity: 0.65 })}
            style={[
              amountTextStyle("title", "real"),
              styles.trailingAmount,
              { color: theme.pocket.ink },
            ]}
          >
            {widenSeparators(view.amount, amountTextStyle("title", "real"))}
          </Animated.Text>
        ) : (
          <Money
            text={view.amount}
            style={[
              amountTextStyle("title", "planned"),
              styles.trailingAmount,
              { color: theme.pocket.pencil },
            ]}
          />
        )}
      </View>
      <Text style={[textStyle("bodyLarge"), { color: theme.colors.onSurface }]}>
        {view.heading}
      </Text>
      <Text style={[textStyle("bodySmall"), { color: muted }]}>{view.why}</Text>
      <View style={styles.pendingFoot}>
        <Button
          variant="text"
          tone="muted"
          label={view.ignoreLabel}
          disabled={confirming}
          onPress={onIgnore}
        />
        <Button
          variant="tonal"
          icon="check"
          label={view.doneLabel}
          disabled={confirming}
          onPress={onDone}
        />
      </View>
    </Pressable>
  );
}

/**
 * A pending transfer's outline, drawn over its container once measured
 * (`useBox`): 1.5dp dashed `pocket.pencilLine`, solid once _C’est fait_ is
 * pressed. The row's (`corner.medium`) and Home's banner's (`corner.large`;
 * owner round 2, item 9).
 */
export function PendingOutline({
  box,
  radius,
  solid,
}: {
  box: { width: number; height: number } | null;
  radius: number;
  solid: boolean;
}) {
  const theme = useTheme();
  if (!box) return null;
  return (
    <Svg
      width={box.width}
      height={box.height}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <Rect
        x={DASH.width / 2}
        y={DASH.width / 2}
        width={box.width - DASH.width}
        height={box.height - DASH.width}
        rx={radius}
        fill="none"
        stroke={theme.pocket.pencilLine}
        strokeWidth={DASH.width}
        strokeDasharray={solid ? undefined : DASH.array}
      />
    </Svg>
  );
}

/** The container's measured size, for an outline drawn over it. */
export function useBox(): [
  { width: number; height: number } | null,
  (e: LayoutChangeEvent) => void,
] {
  const [box, setBox] = useState<{ width: number; height: number } | null>(
    null,
  );
  return [
    box,
    (e) => {
      const { width, height } = e.nativeEvent.layout;
      setBox((b) =>
        b && b.width === width && b.height === height ? b : { width, height },
      );
    },
  ];
}

// ---- history ----

/** A detail's _Historique_ / _Paiements_: day headers and Activity's rows, signed both ways. */
export function HistoryList({
  days,
  onOpen,
}: {
  days: HistoryDay[];
  onOpen: (id: Id) => void;
}) {
  return (
    <View>
      {days.map((day) => (
        <View key={day.key}>
          <DayHeader
            label={day.label}
            header={{ total: null, income: null, spoken: day.label }}
          />
          {day.rows.map((r) => (
            <TransactionRow
              key={r.tx.id}
              text={r.text}
              wrap
              onPress={() => onOpen(r.tx.id)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * A label and its value on one line (the loan's _Mensualité_ _216 € le 10_);
 * from 130 % text the label sits over its value, as a transaction's detail
 * rows: in its column _Mensualité_ broke mid-word at 200 % (G-9).
 */
export function FactRow({
  label,
  value,
  tone,
  style,
}: {
  label: string;
  value: string;
  tone: "ink" | "pencil";
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${value}`}
      style={[styles.fact, stacked && styles.factStacked, style]}
    >
      <Text
        style={[
          textStyle("bodyLarge"),
          stacked ? null : styles.factLabel,
          { color: theme.colors.onSurfaceVariant },
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          textStyle("bodyLarge"),
          stacked ? null : styles.grow,
          { color: tone === "ink" ? theme.pocket.ink : theme.pocket.pencil },
        ]}
      >
        {value}
      </Text>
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
  sectionTitle: {
    paddingHorizontal: space[4],
    paddingTop: space[6],
    paddingBottom: space[2],
  },
  sectionCount: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: space[3],
  },
  sectionButton: { alignItems: "flex-start", paddingStart: space[1] },
  track: {
    height: BAR,
    borderRadius: corner.full,
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: corner.full },
  owed: { position: "absolute", top: 0, height: BAR },
  segments: { height: BAR },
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
  // A 48dp target centered over the name's line: it doesn't make the row taller.
  rowStar: { width: size.touchTarget, minHeight: 24, alignSelf: "stretch" },
  rowStarTarget: {
    position: "absolute",
    top: "50%",
    marginTop: -size.touchTarget / 2,
  },
  splitName: { flexGrow: 1, flexShrink: 1, flexBasis: 0, maxWidth: "100%" },
  grow: { flex: 1, minWidth: 0 },
  loanBody: { gap: space[2] },
  // Wrapped under the name, _Reste à payer_ and its amount stay at the end.
  trailingAmount: { alignItems: "flex-end", marginStart: "auto" },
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
  // _Non attribué_: no avatar, at the pot names' edge.
  unassigned: {
    minHeight: size.listOneLine,
    justifyContent: "center",
    paddingStart: NEST_INDENT + size.avatar + space[4],
    paddingEnd: space[4],
    paddingVertical: space[2],
  },
  pendingLine: { flexDirection: "row", alignItems: "center", gap: space[2] },
  pendingOuter: { paddingHorizontal: space[4] },
  pending: {
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    gap: space[1],
    borderRadius: corner.medium,
    overflow: "hidden",
  },
  pendingHead: { alignItems: "center" },
  // The source's avatar → the destination's.
  pendingPath: { flexDirection: "row", alignItems: "center", gap: space[1] },
  // _Ignorer_ then _C’est fait_, at the row's end; they wrap at large sizes.
  pendingFoot: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: space[2],
    marginTop: space[1],
  },
  fact: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[4],
    minHeight: size.listOneLine,
    paddingVertical: space[2],
  },
  factStacked: { flexDirection: "column", gap: 0 },
  factLabel: { width: 112 },
});

/** A name beside its amount, the amount wrapping under it (`useNameMin`). */
export const splitStyles = { split: styles.split, name: styles.splitName };
