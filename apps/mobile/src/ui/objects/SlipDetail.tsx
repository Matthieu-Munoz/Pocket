// What a slip has no room to say, and what else can be done with it: the
// inside of its sheet, on Home and wherever a discovery slip shows.
import {
  capitalize,
  type DiscoverySlip,
  type HomeSlip,
  type SlipChoice,
  slipChoices,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { useTheme } from "../theme";

/** What waits on Home: what there is to do, then a discovery slip. */
export type WaitingSlip = HomeSlip | DiscoverySlip;

export function SlipDetail({
  slip,
  onChoice,
}: {
  slip: WaitingSlip;
  onChoice: (choice: SlipChoice) => void;
}) {
  const { colors, pocket } = useTheme();
  const text = slip.more?.text;
  const transfer = slip.action.kind === "transfer";
  const choices =
    slip.key === "discovery"
      ? (slip.more?.choices ?? [])
      : slipChoices(slip as HomeSlip);
  return (
    <View style={styles.detail}>
      {/* A transfer's says where the money goes, then why; another's own text
          already says it all. */}
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {transfer || !text ? capitalize(slip.detail) : text}
      </Text>
      {transfer && text ? (
        <Text style={[textStyle("bodyLarge"), { color: pocket.pencil }]}>
          {text}
        </Text>
      ) : null}
      {choices.length > 0 ? (
        <View style={styles.choices}>
          {choices.map((choice) => (
            <Button
              key={choice.kind}
              object
              variant="text"
              label={choice.label}
              onPress={() => onChoice(choice)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { paddingHorizontal: space[4], gap: space[3] },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space[2],
    justifyContent: "center",
  },
});
