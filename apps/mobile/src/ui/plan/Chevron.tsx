// A header's `expand_more`, turned 180° when expanded (`spring.spatial.fast`;
// reduced motion: it swaps without turning). Plan's group headers and the
// bands that stand for their one group start with it (audit X2: nothing
// after an amount).
import { motion } from "@pocket/tokens";
import { useEffect } from "react";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { springFor } from "../motion";
import { Icon } from "../system/Icon";
import { useTheme } from "../theme";

/** `spring.spatial.fast` (Group header § States). */
const CHEVRON_SPRING = springFor(motion.expressive.spatialFast);

export function Chevron({ expanded }: { expanded: boolean }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    const to = expanded ? 1 : 0;
    turn.value = reduced ? to : withSpring(to, CHEVRON_SPRING);
  }, [expanded, reduced, turn]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value * 180}deg` }],
  }));
  return (
    <Animated.View style={style}>
      <Icon name="expand_more" color={colors.onSurfaceVariant} />
    </Animated.View>
  );
}
