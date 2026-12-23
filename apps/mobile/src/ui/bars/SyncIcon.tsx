// The sync state's icon, by the range or the month's name: the arrows turn
// while changes are being sent, a turn a second, and only then. Still under
// reduced motion. Its words are beside it or in the heading's label.
import { useEffect } from "react";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { TURN } from "../motion";
import type { RangeSyncView } from "../sync/sync-status";
import { Icon } from "../system/Icon";
import { useReducedMotion } from "../system/useReducedMotion";
import { useTheme } from "../theme";

export function SyncIcon({
  view,
  size,
}: {
  view: RangeSyncView;
  size: number;
}) {
  const { colors } = useTheme();
  const turns = !useReducedMotion() && view.icon === "sync";
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!turns) return;
    turn.value = withRepeat(withTiming(1, TURN), -1);
    return () => {
      cancelAnimation(turn);
      turn.value = 0;
    };
  }, [turns, turn]);
  const turning = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 360}deg` }],
  }));
  return (
    <Animated.View style={turning}>
      <Icon
        name={view.icon}
        color={view.error ? colors.error : colors.onSurfaceVariant}
        size={size}
      />
    </Animated.View>
  );
}
