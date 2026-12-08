// The entry options row (pocket-components § Entry options): one row of
// Pocket chips scrolling sideways, opened scrolled to the start: _Compte_
// and _Date_, then the set extras (_Compte pour décembre_, _Remboursement_),
// then _Description_ and _Étiquettes_. Each chip says field and value to
// TalkBack (_Compte : Compte courant_).
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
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
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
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
    </ScrollView>
  );
}

/** _Compte : Compte courant_ */
export function spokenOption(field: string, value: string): string {
  return ADD_COPY.spokenField(field, value);
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: space[4], columnGap: space[2] },
});
