// The sync status icon (pocket-components § Sync status): in the top app bar
// of Home and Activity, before the actions, only when there is something to
// say. `cloud_off`, `sync` (one turn a second, linear; it doesn't turn
// under reduced motion) or `sync_problem` (`error`, the only red), with a count badge:
// queued in `primary` / `onPrimary`, failed in `error` / `onError`. Queued
// or failed operations open the sheet _Pas encore envoyées_; otherwise a tap
// shows the plain tooltip with the label. A state change is announced
// politely (offline, failed), never while sending.
import { corner, motion, size, space } from "@pocket/tokens";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import type { LocalData } from "@/data/local";
import { useSyncStatus } from "@/data/sync";
import { fetchedTransaction, hiddenFetched } from "../activity/useOlderMonth";
import { textStyle } from "../fonts";
import { useSessionSet } from "../session-store";
import { Icon } from "../system/Icon";
import { usePlainTooltip } from "../system/Tooltip";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import { SyncSheet } from "./SyncSheet";
import {
  pendingRows,
  syncCounts,
  syncSheetOpen,
  syncStatusView,
} from "./sync-status";

export function SyncStatusButton({ data }: { data: LocalData }) {
  const status = useSyncStatus();
  // Counted in transactions, as the sheet lists them.
  const view = syncStatusView(syncCounts(status, data.delivery));
  const [sheet, setSheet] = useState(false);

  // Polite announcements: going offline, a failure.
  const announced = useRef(status.state);
  useEffect(() => {
    const before = announced.current;
    announced.current = status.state;
    if (before === status.state || !view) return;
    if (status.state === "offline" || status.state === "failed")
      AccessibilityInfo.announceForAccessibility(view.label);
  }, [status.state, view]);

  // The sheet stays open while a retry sends, and closes once there's
  // nothing left to list.
  const hidden = useSessionSet(hiddenFetched);
  const rows = useMemo(
    () =>
      pendingRows(data.transactions, data.delivery, fetchedTransaction, hidden),
    [data, hidden],
  );
  useEffect(() => {
    if (sheet && !syncSheetOpen(sheet, rows.length, status)) setSheet(false);
  }, [sheet, rows.length, status]);

  if (!view) return null;
  return (
    <>
      <StatusIcon
        view={view}
        onPress={view.opensSheet ? () => setSheet(true) : undefined}
      />
      {sheet ? (
        <SyncSheet
          data={data}
          rows={rows}
          status={status}
          onClose={() => setSheet(false)}
        />
      ) : null}
    </>
  );
}

function StatusIcon({
  view,
  onPress,
}: {
  view: NonNullable<ReturnType<typeof syncStatusView>>;
  /** Opens the sheet; without it a tap shows the tooltip. */
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { show, tooltip } = usePlainTooltip(view.label);
  const tint =
    view.icon === "sync_problem" ? colors.error : colors.onSurfaceVariant;

  const turn = useSharedValue(0);
  const spin = view.spinning && !reducedMotion;
  useEffect(() => {
    if (!spin) {
      cancelAnimation(turn);
      turn.value = 0;
      return;
    }
    turn.value = withRepeat(
      withTiming(360, { duration: motion.loader.spin, easing: Easing.linear }),
      -1,
    );
  }, [spin, turn]);
  const turning = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value}deg` }],
  }));

  return (
    <Pressable
      onPress={onPress ?? show}
      onLongPress={show}
      accessibilityRole="button"
      accessibilityLabel={view.label}
      android_ripple={{
        color: withOpacity(tint, motion.stateLayer.pressed),
        borderless: true,
        radius: size.touchTarget / 2,
      }}
      style={styles.target}
    >
      {tooltip}
      <Animated.View style={turning}>
        <Icon name={view.icon} color={tint} />
      </Animated.View>
      {view.badge ? (
        <View
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.badge,
            {
              backgroundColor:
                view.badge.tone === "error" ? colors.error : colors.primary,
            },
          ]}
        >
          <Text
            style={[
              textStyle("labelSmall"),
              {
                color:
                  view.badge.tone === "error"
                    ? colors.onError
                    : colors.onPrimary,
              },
            ]}
          >
            {view.badge.count}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    width: size.touchTarget,
    height: size.touchTarget,
    alignItems: "center",
    justifyContent: "center",
  },
  // M3's large badge on the icon's top end corner.
  badge: {
    position: "absolute",
    top: space[1] + space.half,
    left: size.touchTarget / 2 + space[1],
    minWidth: size.badge,
    height: size.badge,
    paddingHorizontal: space[1],
    borderRadius: corner.full,
    alignItems: "center",
    justifyContent: "center",
  },
});
