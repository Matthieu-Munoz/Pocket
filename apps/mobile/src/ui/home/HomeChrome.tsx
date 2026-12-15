// Home's banner (pocket-components § Home banner): a quiet
// `surfaceContainerLow` row: leading icon, headline, the text action beside
// the `close` icon button. Its words take two lines at most (audit M4): the
// supporting line is spoken, not drawn. A headline that needs more beside
// its action takes the action under it instead, whole: the words are nowhere
// else on screen. From 130 % text that is always so, with the supporting
// line. The month title moved to the header (`ui/bars/Headers.tsx`, bars spec
// § Header, Accueil).
//
// The pending transfers' banner takes the pending row's look instead (owner
// round 2, item 9; home.md § The pending-transfers banner): the dashed
// `pocket.pencilLine` outline, `corner.large`, the page showing through. One
// transfer: its source avatar, the sentence, the row's why, and the row's
// _Ignorer_ and _C’est fait_ as text buttons, spoken as the row with its
// custom actions. Several: _2 virements à faire · 306,40 €_, the total in
// pencil, and _Voir_.
import type { HomeBanner as Banner } from "@pocket/shared";
import { corner, size, space, type } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { PendingItem } from "../accounts/comptes-model";
import { PendingOutline, SourceAvatar, useBox } from "../accounts/parts";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { boxNow } from "../layout-now";
import { widenSeparators } from "../pocket/MoneyText";
import type { ViewInstance } from "../splash/target";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";

/** ✕'s label, and its custom action on the one-transfer banner. */
const CLOSE = "Fermer";
/** A banner's words beside their action, at most. */
const BANNER_LINES = 2;

/**
 * Whether `words` need more than `BANNER_LINES` beside an action and ✕:
 * a copy of the line, unseen, has them wrap in the room they would get. The
 * answer comes before the first frame where the layout can be read then.
 * Give `action` to the action's box and draw `copy` in the banner.
 */
function useTallWords(words: ReactNode, off: boolean) {
  const { fontScale } = useWindowDimensions();
  const actionRef = useRef<ViewInstance | null>(null);
  const copyRef = useRef<ViewInstance | null>(null);
  const [actionWidth, setActionWidth] = useState(0);
  const [height, setHeight] = useState(0);
  // No dependencies: the words, the room and the text size all change it,
  // and a size already known changes nothing.
  useLayoutEffect(() => {
    const action = boxNow(actionRef.current).width;
    if (action > 0) setActionWidth(action);
    const copy = boxNow(copyRef.current).height;
    if (copy > 0) setHeight(copy);
  });
  const limit = (BANNER_LINES + 0.5) * type.bodyLarge.lineHeight * fontScale;
  return {
    tall: !off && height > limit,
    action: {
      ref: actionRef,
      onLayout: (e: LayoutChangeEvent) =>
        setActionWidth(e.nativeEvent.layout.width),
    },
    copy:
      off || actionWidth <= 0 ? null : (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={styles.measure}
        >
          <Text
            ref={copyRef}
            testID="banner-measure"
            onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
            style={[textStyle("bodyLarge"), styles.measured]}
          >
            {words}
          </Text>
          <View style={{ width: actionWidth + size.touchTarget }} />
        </View>
      ),
  };
}

export function HomeBannerRow({
  banner,
  row = null,
  confirming = false,
  onAction,
  onClose,
  onDone,
  onIgnore,
}: {
  banner: Banner;
  /** The one pending transfer, as its row reads: settled on the banner. */
  row?: PendingItem | null;
  /** _C’est fait_ pressed: the outline turns solid for a moment. */
  confirming?: boolean;
  onAction: () => void;
  onClose: () => void;
  onDone?: () => void;
  onIgnore?: () => void;
}) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const [box, onLayout] = useBox();
  const large = stacksAt(useWindowDimensions().fontScale);
  const pending = banner.pending ?? null;
  const total = pending?.total ?? null;
  const look = pending
    ? undefined
    : { backgroundColor: theme.colors.surfaceContainerLow };
  const words: ReactNode = [
    widenSeparators(
      total ? `${banner.headline} · ` : banner.headline,
      textStyle("bodyLarge"),
    ),
    total ? (
      <Text
        key="total"
        style={[
          amountTextStyle("body", "planned"),
          { color: theme.pocket.pencil },
        ]}
      >
        {widenSeparators(total.text, amountTextStyle("body", "planned"))}
      </Text>
    ) : null,
  ];
  const {
    tall,
    action: actionBox,
    copy,
  } = useTallWords(words, large || row !== null);
  const stacked = large || tall;
  const closeButton = (
    <IconButton icon="close" label={CLOSE} onPress={onClose} color={muted} />
  );

  if (row) {
    const { view } = row;
    return (
      <View
        accessible
        accessibilityRole="summary"
        accessibilityLabel={view.spoken}
        accessibilityActions={[
          { name: "done", label: view.doneLabel },
          { name: "ignore", label: view.ignoreLabel },
          { name: "dismiss", label: CLOSE },
        ]}
        onAccessibilityAction={(e) => {
          const name = e.nativeEvent.actionName;
          if (name === "done") onDone?.();
          if (name === "ignore") onIgnore?.();
          if (name === "dismiss") onClose();
        }}
        onLayout={onLayout}
        style={styles.banner}
      >
        <PendingOutline box={box} radius={corner.large} solid={confirming} />
        <View style={styles.bannerTop}>
          <View style={styles.bannerAvatar}>
            <SourceAvatar look={row.avatar} box={size.avatarDense} />
          </View>
          <View style={styles.bannerText}>
            <Text
              style={[
                textStyle("bodyLarge"),
                { color: theme.colors.onSurface },
              ]}
            >
              {widenSeparators(banner.headline, textStyle("bodyLarge"))}
            </Text>
            {large ? (
              <Text style={[textStyle("bodySmall"), { color: muted }]}>
                {view.why}
              </Text>
            ) : null}
          </View>
          {closeButton}
        </View>
        <View style={styles.bannerActions}>
          <Button
            variant="text"
            tone="muted"
            label={view.ignoreLabel}
            disabled={confirming}
            onPress={() => onIgnore?.()}
          />
          <Button
            variant="text"
            label={view.doneLabel}
            disabled={confirming}
            onPress={() => onDone?.()}
          />
        </View>
      </View>
    );
  }

  // The headline and its line are one stop (the 7c walk: the banner's label
  // then its headline said the headline twice); ✕ and the action follow.
  const spoken = [pending?.spoken ?? banner.headline, banner.supporting]
    .filter(Boolean)
    .join(". ");
  const action = (
    <View testID="banner-action" {...actionBox} style={styles.bannerActionBox}>
      <Button
        variant="text"
        label={banner.action}
        accessibilityLabel={banner.actionLabel}
        onPress={onAction}
      />
    </View>
  );
  return (
    <View
      accessibilityRole="summary"
      onLayout={pending ? onLayout : undefined}
      style={[styles.banner, stacked ? null : styles.bannerOneRow, look]}
    >
      {pending ? (
        <PendingOutline box={box} radius={corner.large} solid={false} />
      ) : null}
      <View
        testID="banner-line"
        style={stacked ? styles.bannerTop : styles.bannerLine}
      >
        <View style={stacked ? styles.bannerIcon : null}>
          <Icon name={banner.icon as SymbolName} color={muted} />
        </View>
        <View
          accessible
          accessibilityLabel={spoken}
          style={stacked ? styles.bannerText : styles.bannerWords}
        >
          <Text
            testID="banner-headline"
            numberOfLines={stacked ? undefined : BANNER_LINES}
            style={[textStyle("bodyLarge"), { color: theme.colors.onSurface }]}
          >
            {words}
          </Text>
          {large && banner.supporting ? (
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {widenSeparators(banner.supporting, textStyle("bodyMedium"))}
            </Text>
          ) : null}
        </View>
        {stacked ? null : action}
        {closeButton}
      </View>
      {stacked ? <View style={styles.bannerAction}>{action}</View> : null}
      {copy}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: space[4],
    marginTop: space[2],
    borderRadius: corner.large,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[3],
    minHeight: size.listTwoLine,
  },
  bannerTop: { flexDirection: "row", alignItems: "flex-start", gap: space[4] },
  bannerIcon: { paddingTop: space[2] },
  // The 32dp avatar sits in the 24dp icon's place, its centre on the headline.
  bannerAvatar: { paddingTop: space[1] },
  bannerText: { flex: 1, paddingTop: space[2], gap: space[1] },
  bannerAction: { alignItems: "flex-end" },
  // The label's own width in both layouts: the copy's room is counted on it.
  bannerActionBox: { flexShrink: 0, maxWidth: "100%" },
  // Below 130 %: icon, words, action and ✕ on one line. The controls' own
  // 48dp and padding keep the edges, so the gaps are tighter.
  bannerOneRow: { paddingVertical: space[2], justifyContent: "center" },
  bannerLine: { flexDirection: "row", alignItems: "center" },
  bannerWords: { flex: 1, marginStart: space[3] },
  // `bannerLine` between the banner's own paddings, words only.
  measure: {
    position: "absolute",
    top: 0,
    left: space[4],
    right: space[2],
    opacity: 0,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  measured: { flex: 1, marginStart: size.icon + space[3] },
  // _Ignorer_ then _C’est fait_, at the end; they wrap at large sizes.
  bannerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: space[2],
  },
});
