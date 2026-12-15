// A month's content on Home: it fades in (a short cross-fade, under reduced
// motion too) when the month changes.
//
// The fade is on an inner view: Reanimated drops a move that comes to a view
// while its entering animation plays, so a banner that grew just then left
// the hero where it was, over the banner's action. The outer view takes the
// move; it has no look, so it must be kept from being flattened away.
import type { ReactNode } from "react";
import { View } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";

const FADE = FadeIn.reduceMotion(ReduceMotion.Never);

export function MonthFade({ children }: { children: ReactNode }) {
  return (
    <View collapsable={false}>
      <Animated.View entering={FADE}>{children}</Animated.View>
    </View>
  );
}
