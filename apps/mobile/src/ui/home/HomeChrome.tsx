// Home's banner (pocket-components § Home banner): a quiet
// `surfaceContainerLow` row: leading icon, headline, the text action beside
// the `close` icon button. Its words take two lines at most (audit M4): the
// supporting line is spoken, not drawn. A headline that needs more beside
// its action takes the action under it instead, whole: the words are nowhere
// else on screen. From 130 % text that is always so, with the supporting
// line. The month title moved to the header (`ui/bars/Headers.tsx`, bars spec
// § Header, Accueil).
//
// Transfers sit below the pocket. Reveal the actions in place, keeping
// the summary reachable as a single button with TalkBack custom actions.
import type { HomeBanner as Banner } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { PendingItem } from "../accounts/comptes-model";
import { PendingOutline, SourceAvatar, useBox } from "../accounts/parts";
import { stacksAt } from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { widenSeparators } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { BANNER_LINES, useTallWords } from "./tall-words";

/** ✕'s label, and its custom action on the one-transfer banner. */
const CLOSE = "Fermer";
type BannerProps = {
  banner: Banner;
  /** The one pending transfer, as its row reads: settled on the banner. */
  row?: PendingItem | null;
  /** _C’est fait_ pressed: the outline turns solid for a moment. */
  confirming?: boolean;
  onAction: () => void;
  onClose: () => void;
  onDone?: () => void;
  onIgnore?: () => void;
};

export function HomeBannerRow(props: BannerProps) {
  if (props.banner.kind === "pendingTransfers")
    return <TransferReminder {...props} />;
  return <BannerLine {...props} />;
}

function TransferReminder({
  banner,
  row,
  confirming = false,
  onAction,
  onClose,
  onDone,
  onIgnore,
}: BannerProps) {
  const { colors, pocket } = useTheme();
  const [box, onLayout] = useBox();
  const [expanded, setExpanded] = useState(false);
  const total = banner.pending?.total;
  const view = row?.view;
  const planned = amountTextStyle("small", "planned");
  const label = textStyle("bodyMedium");
  return (
    <View style={styles.reminder} onLayout={onLayout}>
      {expanded || confirming ? (
        <PendingOutline box={box} radius={corner.large} solid={confirming} />
      ) : null}
      <RingPressable
        accessible
        accessibilityRole="button"
        ring={{ radius: corner.large, inside: true }}
        accessibilityState={{ expanded }}
        accessibilityLabel={
          view?.spoken ?? banner.pending?.spoken ?? banner.headline
        }
        accessibilityActions={[
          ...(view && !confirming
            ? [
                { name: "done", label: view.doneLabel },
                { name: "ignore", label: view.ignoreLabel },
              ]
            : []),
          { name: "dismiss", label: CLOSE },
        ]}
        onAccessibilityAction={(e) => {
          const name = e.nativeEvent.actionName;
          if (name === "done" && !confirming) onDone?.();
          if (name === "ignore" && !confirming) onIgnore?.();
          if (name === "dismiss") onClose();
        }}
        onPress={() => setExpanded((value) => !value)}
        style={[
          styles.reminderToggle,
          (expanded || confirming) && styles.inset,
        ]}
      >
        {row ? (
          <SourceAvatar look={row.avatar} box={size.avatarDense} />
        ) : (
          <Icon
            name={banner.icon as SymbolName}
            color={colors.onSurfaceVariant}
          />
        )}
        <Text style={[label, styles.reminderText, { color: colors.onSurface }]}>
          {widenSeparators(
            total ? `${banner.headline} · ` : banner.headline,
            label,
          )}
          {total ? (
            <Text style={[planned, { color: pocket.pencil }]}>
              {widenSeparators(total.text, planned)}
            </Text>
          ) : null}
        </Text>
        <Icon
          name={expanded ? "expand_less" : "expand_more"}
          color={colors.onSurfaceVariant}
        />
      </RingPressable>
      {expanded ? (
        <>
          {view?.why ? (
            <Text
              importantForAccessibility="no"
              style={[
                textStyle("bodySmall"),
                styles.why,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {view.why}
            </Text>
          ) : null}
          <View style={styles.bannerActions}>
            <IconButton
              icon="close"
              label={CLOSE}
              onPress={onClose}
              color={colors.onSurfaceVariant}
            />
            {view ? (
              <>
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
              </>
            ) : (
              <Button
                variant="text"
                label={banner.action}
                accessibilityLabel={banner.actionLabel}
                onPress={onAction}
              />
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

function BannerLine({ banner, onAction, onClose }: BannerProps) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const large = stacksAt(useWindowDimensions().fontScale);
  const look = { backgroundColor: theme.colors.surfaceContainerLow };
  const words = widenSeparators(banner.headline, textStyle("bodyLarge"));
  const {
    tall,
    action: actionBox,
    copy,
  } = useTallWords(words, {
    off: large,
    trailing: size.touchTarget,
  });
  const stacked = large || tall;
  const closeButton = (
    <IconButton icon="close" label={CLOSE} onPress={onClose} color={muted} />
  );

  // The headline and its line are one stop (the 7c walk: the banner's label
  // then its headline said the headline twice); ✕ and the action follow.
  const spoken = [banner.headline, banner.supporting]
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
      style={[styles.banner, stacked ? null : styles.bannerOneRow, look]}
    >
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
  reminder: { marginHorizontal: space[4], marginTop: space[2] },
  reminderToggle: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    paddingVertical: space[1],
    gap: space[2],
  },
  inset: { paddingHorizontal: space[3] },
  reminderText: { flex: 1 },
  why: { paddingHorizontal: space[4] },
  bannerText: { flex: 1, paddingTop: space[2], gap: space[1] },
  bannerAction: { alignItems: "flex-end" },
  // The label's own width in both layouts: the copy's room is counted on it.
  bannerActionBox: { flexShrink: 0, maxWidth: "100%" },
  // Below 130 %: icon, words, action and ✕ on one line. The controls' own
  // 48dp and padding keep the edges, so the gaps are tighter.
  bannerOneRow: { paddingVertical: space[2], justifyContent: "center" },
  bannerLine: { flexDirection: "row", alignItems: "center" },
  bannerWords: { flex: 1, marginStart: space[3] },
  // _Ignorer_ then _C’est fait_, at the end; they wrap at large sizes.
  bannerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    paddingHorizontal: space[2],
    alignItems: "center",
    gap: space[2],
  },
});
