// A pot's avatar (pocket-components § Avatars, Pot): the brand pocket
// proportion of the pocket shape in the group fill of the savings line that
// feeds it (`potTone`), the `savings` icon in its on-fill. Decorative: the
// row or chip names the pot.
import { size as sizes } from "@pocket/tokens";
import { View } from "react-native";
import { Icon } from "../system/Icon";
import { PocketShape } from "../system/PocketShape";
import type { PocketTone } from "../system/pocket-shape";
import { toneColors } from "../system/pocket-shape";
import { useTheme } from "../theme";

const SIZES = {
  row: { box: sizes.avatar, icon: sizes.icon },
  chip: { box: sizes.avatarChip, icon: sizes.iconInline },
} as const;

export function PotAvatar({
  tone,
  size,
}: {
  tone: PocketTone;
  size: keyof typeof SIZES;
}) {
  const theme = useTheme();
  const { box, icon } = SIZES[size];
  const colors = toneColors(tone, theme);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: box, height: box }}
    >
      <PocketShape
        tone={tone}
        style={{
          width: box,
          height: box,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="savings" size={icon} color={colors.content} />
      </PocketShape>
    </View>
  );
}
