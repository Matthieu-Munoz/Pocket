// _Noté deux fois ?_ (activite `index.html:514`, audit RA-06): the two
// entries as the lock lists them (the name over _à 09:40, sur le
// téléphone_, the amount at the end), then _Supprimer le deuxième_ and
// _Garder les deux_, the words both apps share.
import {
  type ActivityDuplicate,
  duplicateRowMeta,
  ACTIVITY_COPY as SHARED,
  type Transaction,
} from "@pocket/shared";
import { corner, space } from "@pocket/tokens";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { MoneyText } from "../pocket/MoneyText";
import { Button } from "../system/Button";
import { InfoSheet } from "../system/InfoSheet";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { activityRow, type RowContext } from "./days";
import { openTransaction } from "./routes";

export function DuplicateSheet({
  pair,
  ctx,
  onClose,
  onRemove,
  onKeep,
}: {
  pair: ActivityDuplicate;
  ctx: RowContext;
  onClose: () => void;
  /** The second entry, deleted (with its _Annuler_). */
  onRemove: (tx: Transaction) => void;
  onKeep: (key: string) => void;
}) {
  const { colors } = useTheme();
  const words = SHARED.duplicate;
  const rows = [
    [pair.first, pair.firstDevice],
    [pair.second, pair.secondDevice],
  ] as const;
  return (
    <InfoSheet title={words.title} cross onClose={onClose}>
      {(close) => (
        <View style={styles.body}>
          {rows.map(([tx, device]) => (
            <RingPressable
              key={tx.id}
              ring={{ radius: corner.small, inside: true }}
              accessibilityRole="button"
              onPress={() =>
                close(() => {
                  onClose();
                  openTransaction(tx.id);
                })
              }
              style={styles.row}
            >
              <View style={styles.texts}>
                <Text
                  style={[textStyle("bodyLarge"), { color: colors.onSurface }]}
                >
                  {activityRow(tx, ctx).primary}
                </Text>
                <Text
                  style={[
                    textStyle("bodyMedium"),
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {duplicateRowMeta(
                    tx,
                    device,
                    ctx.accounts.get(tx.accountId)?.name,
                  )}
                </Text>
              </View>
              <MoneyText cents={tx.amount} kind="real" />
            </RingPressable>
          ))}
          <Button
            variant="primary"
            label={words.removeSecond}
            onPress={() => {
              close();
              onRemove(pair.second);
            }}
          />
          <Button
            variant="text"
            label={words.keepBoth}
            onPress={() => {
              close();
              onKeep(pair.key);
            }}
          />
        </View>
      )}
    </InfoSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[3], paddingHorizontal: space[4] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    minHeight: space[12] + space[1],
  },
  texts: { flex: 1 },
});
