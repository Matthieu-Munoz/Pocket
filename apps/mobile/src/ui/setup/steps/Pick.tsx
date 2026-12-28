// What can still be added on a step, one tap each (onboarding design
// § Setup): the prototype's dashed choices, 44 high in their 48dp target.
import { corner, lock, size, space } from "@pocket/tokens";
import { type ReactNode, type Ref, useState } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { objectTextStyle, textFamily } from "../../fonts";
import { Dashes } from "../../objects/Dashes";
import { Icon, type SymbolName } from "../../system/Icon";
import { RingPressable } from "../../system/RingPressable";
import { useReducedMotion } from "../../system/useReducedMotion";
import { useTheme } from "../../theme";

export function Picks({ children }: { children: ReactNode }) {
  return <View style={styles.picks}>{children}</View>;
}

export function Pick({
  icon,
  label,
  onPress,
  ref,
}: {
  icon: string;
  label: string;
  onPress: () => void;
  ref?: Ref<HostInstance>;
}) {
  const { pocket } = useTheme();
  const reduced = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  return (
    <RingPressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      ring={{ radius: corner.small }}
      layer={false}
      style={styles.target}
    >
      <View
        style={[
          styles.face,
          pressed && !reduced ? styles.down : null,
          pressed ? { backgroundColor: pocket.rule } : null,
        ]}
      >
        <Dashes color={pocket.pencilLine} radius={corner.small} />
        <Icon
          name={icon as SymbolName}
          size={size.iconDense}
          color={pocket.pencil}
        />
        <Text style={[styles.label, { color: pocket.ink }]}>{label}</Text>
      </View>
    </RingPressable>
  );
}

/** The locked choice's height. */
const FACE = lock.size.objectRow;

const styles = StyleSheet.create({
  // 14 over the first row and 8 between them, less what the targets take.
  picks: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space[2],
    rowGap: space[2] - (size.touchTarget - FACE),
    marginTop: space[3],
  },
  target: { minHeight: size.touchTarget, justifyContent: "center" },
  face: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: FACE,
    paddingStart: space[2] + space.half,
    paddingEnd: space[3] + space.half,
    paddingVertical: space[1],
    gap: space[2],
    borderRadius: corner.small,
  },
  down: { transform: [{ translateY: space.half }] },
  // A label too long for the line wraps in its choice.
  label: {
    ...objectTextStyle("label"),
    fontFamily: textFamily(500),
    flexShrink: 1,
  },
});
