// The entry options row (pocket-components § Entry options; quick add
// § Screen 2): Pocket chips at the bottom of screen 2, _Compte_ and _Date_,
// then the set extras (_Compte pour décembre_, _Remboursement_), then _Note_
// and _Étiquettes_. It never scrolls under the thumb: when the chips don't
// fit one line (200 % font) they wrap to a second. Each chip says field and
// value to TalkBack (_Compte : Compte courant_).
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Chip } from "../system/Chip";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";
import { ADD_COPY } from "./copy";

export type OptionChip = {
  key: string;
  icon: SymbolName;
  label: string;
  /** What TalkBack says (field and value). */
  spoken: string;
  onPress: () => void;
};

function SpokenChip({
  spoken,
  onPress,
  children,
}: {
  spoken: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={onPress}
    >
      {children}
    </View>
  );
}

export function OptionsRow({ chips }: { chips: OptionChip[] }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {chips.map((c) => (
        <SpokenChip key={c.key} spoken={c.spoken} onPress={c.onPress}>
          <Chip
            label={c.label}
            leading={
              <Icon
                name={c.icon}
                size={size.iconInline}
                color={theme.colors.onSurfaceVariant}
              />
            }
            onPress={c.onPress}
            testID={`option-${c.key}`}
          />
        </SpokenChip>
      ))}
    </View>
  );
}

/** _Compte : Compte courant_ */
export function spokenOption(field: string, value: string): string {
  return ADD_COPY.spokenField(field, value);
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: space[4],
    columnGap: space[2],
  },
});
