// A banner's words beside their action (audit M4): two lines at most. Words
// that need more take the action under them, whole. For Home's banners and
// the 12 words' one (`keys/index.tsx`), whose rows have the same paddings.
import { size, space, type } from "@pocket/tokens";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { textStyle } from "../fonts";
import { boxNow } from "../layout-now";
import type { ViewInstance } from "../splash/target";

/** A banner's words beside their action, at most. */
export const BANNER_LINES = 2;

/**
 * Whether `words` need more than `BANNER_LINES` beside an action and
 * what follows it (`trailing` dp: ✕, or nothing):
 * a copy of the line, unseen, has them wrap in the room they would get. The
 * answer comes before the first frame where the layout can be read then.
 * Give `action` to the action's box and draw `copy` in the banner.
 */
export function useTallWords(
  words: ReactNode,
  { off, trailing }: { off: boolean; trailing: number },
) {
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
          <View style={{ width: actionWidth + trailing }} />
        </View>
      ),
  };
}

const styles = StyleSheet.create({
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
});
