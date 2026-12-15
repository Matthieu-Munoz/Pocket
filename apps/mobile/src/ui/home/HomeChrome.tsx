// Home's banner (pocket-components § Home banner): a quiet
// `surfaceContainerLow` row: leading icon, headline, a `close` icon button,
// the text action under it. The month title moved to the header
// (`ui/bars/Headers.tsx`, bars spec § Header, Accueil).
//
// The pending transfers' banner takes the pending row's look instead (owner
// round 2, item 9; home.md § The pending-transfers banner): the dashed
// `pocket.pencilLine` outline, `corner.large`, the page showing through. One
// transfer: its source avatar, the sentence, the row's why, and the row's
// _Ignorer_ and _C’est fait_ as text buttons, spoken as the row with its
// custom actions. Several: _2 virements à faire · 306,40 €_, the total in
// pencil, and _Voir_.
import type { HomeBanner as Banner } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import type { PendingItem } from "../accounts/comptes-model";
import { PendingOutline, SourceAvatar, useBox } from "../accounts/parts";
import { amountTextStyle, textStyle } from "../fonts";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { useTheme } from "../theme";

/** ✕'s label, and its custom action on the one-transfer banner. */
const CLOSE = "Fermer";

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
  const pending = banner.pending ?? null;
  const total = pending?.total ?? null;
  const look = pending
    ? undefined
    : { backgroundColor: theme.colors.surfaceContainerLow };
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
              {banner.headline}
            </Text>
            <Text style={[textStyle("bodySmall"), { color: muted }]}>
              {view.why}
            </Text>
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
  return (
    <View
      accessibilityRole="summary"
      onLayout={pending ? onLayout : undefined}
      style={[styles.banner, look]}
    >
      {pending ? (
        <PendingOutline box={box} radius={corner.large} solid={false} />
      ) : null}
      <View style={styles.bannerTop}>
        <View style={styles.bannerIcon}>
          <Icon name={banner.icon as SymbolName} color={muted} />
        </View>
        <View accessible accessibilityLabel={spoken} style={styles.bannerText}>
          <Text
            style={[textStyle("bodyLarge"), { color: theme.colors.onSurface }]}
          >
            {total ? `${banner.headline} · ` : banner.headline}
            {total ? (
              <Text
                style={[
                  amountTextStyle("body", "planned"),
                  { color: theme.pocket.pencil },
                ]}
              >
                {total.text}
              </Text>
            ) : null}
          </Text>
          {banner.supporting ? (
            <Text style={[textStyle("bodyMedium"), { color: muted }]}>
              {banner.supporting}
            </Text>
          ) : null}
        </View>
        {closeButton}
      </View>
      <View style={styles.bannerAction}>
        <Button
          variant="text"
          label={banner.action}
          accessibilityLabel={banner.actionLabel}
          onPress={onAction}
        />
      </View>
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
  // _Ignorer_ then _C’est fait_, at the end; they wrap at large sizes.
  bannerActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: space[2],
  },
});
