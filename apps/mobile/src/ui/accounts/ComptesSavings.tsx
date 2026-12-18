import {
  type ComptesPot,
  type ComptesView,
  COMPTES_COPY as copy,
  formatMoney,
  type Id,
} from "@pocket/shared";
import {
  breakpoint,
  corner,
  motion,
  objectType,
  size,
  space,
  type,
} from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import {
  ONE_COLUMN_AT_FONT_SCALE,
  scaleAtLeast,
  stacksAt,
} from "../font-scale";
import { amountTextStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { Button } from "../system/Button";
import { Icon, type SymbolName } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { ComptesSectionsProps } from "./ComptesSections";
import { openAccount, openPot } from "./routes";

type Accounts = ComptesView["savings"]["accounts"];
type Props = Pick<
  ComptesSectionsProps,
  "onCreatePot" | "renderPot" | "onSheet"
> & { accounts: Accounts };

function CreatePot({
  accountId,
  onCreatePot,
}: {
  accountId?: Id;
  onCreatePot: Props["onCreatePot"];
}) {
  const { pocket, colors } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  return (
    <RingPressable
      accessibilityLabel={copy.createPot}
      accessibilityHint={copy.noPots}
      accessibilityRole="button"
      onPress={() => onCreatePot(accountId)}
      ring={{ radius: corner.medium }}
      android_ripple={{
        color: withOpacity(pocket.ink, motion.stateLayer.pressed),
      }}
      style={[styles.empty, stacked && styles.stacked]}
    >
      <View
        style={styles.outline}
        importantForAccessibility="no-hide-descendants"
      >
        <Svg height={84} width={113} style={StyleSheet.absoluteFill}>
          <Path
            d="M13 1H100Q112 1 112 13V54A55.5 29 0 0 1 1 54V13Q1 1 13 1Z"
            stroke={pocket.pencilLine}
            strokeWidth={size.strokeObject}
            strokeDasharray="4 3"
            fill="none"
          />
        </Svg>
        <Icon name="add" color={colors.primary} />
      </View>
      <View style={!stacked && styles.grow}>
        <Text style={[styles.create, { color: colors.primary }]}>
          {copy.createPot}
        </Text>
        <Text style={[styles.label, { color: pocket.pencil }]}>
          {copy.noPots}
        </Text>
      </View>
    </RingPressable>
  );
}

function PotGrid({
  pots,
  renderPot,
}: {
  pots: ComptesPot[];
  renderPot: Props["renderPot"];
}) {
  const { pocket } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < breakpoint.slim;
  const columns = scaleAtLeast(fontScale, ONE_COLUMN_AT_FONT_SCALE)
    ? 1
    : stacksAt(fontScale)
      ? 2
      : 3;
  const lines = [];
  for (let i = 0; i < pots.length; i += columns) {
    const row = pots.slice(i, i + columns);
    // A short final row keeps the same column widths and start alignment.
    lines.push(
      <View
        key={row[0]?.id}
        style={[styles.row, { gap: narrow ? space[2] : space[3] }]}
      >
        {row.map((pot) => (
          <RingPressable
            key={pot.id}
            accessibilityRole="button"
            accessibilityLabel={pot.spoken}
            ring={{ radius: corner.medium }}
            android_ripple={{
              color: withOpacity(pocket.ink, motion.stateLayer.pressed),
            }}
            style={styles.grow}
            onPress={() => openPot(pot.id)}
          >
            <View
              importantForAccessibility="no-hide-descendants"
              style={styles.drawing}
            >
              {renderPot(pot)}
            </View>
            {/* The name wraps by words, whole (FY-01). */}
            <Text
              style={[
                styles.label,
                styles.center,
                columns > 1 && {
                  minHeight: 2 * textStyle("bodyMedium").lineHeight * fontScale,
                  textAlignVertical: "bottom",
                },
                { color: pocket.ink },
                narrow && textStyle("bodyMedium"),
              ]}
            >
              {pot.name}
            </Text>
            <MoneyInText
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.balance,
                { color: pocket.ink },
                narrow && amountTextStyle("pot", "real"),
              ]}
            >
              {pot.balance}
            </MoneyInText>
            <MoneyInText style={[styles.fact, { color: pocket.pencil }]}>
              {pot.fact}
            </MoneyInText>
          </RingPressable>
        ))}
        {row.length < columns ? <View style={styles.grow} /> : null}
        {row.length + 1 < columns ? <View style={styles.grow} /> : null}
      </View>,
    );
  }
  return <View style={styles.grid}>{lines}</View>;
}

function SavingsRow({
  account,
  beforeOutline,
}: {
  account: Accounts[number];
  /** The dashed pot comes right under it: no pots' own room between them. */
  beforeOutline: boolean;
}) {
  const { pocket } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = stacksAt(fontScale);
  // On more than one line: 16 to the dashed pot, not the one-line row's 12.
  const [tall, setTall] = useState(false);
  return (
    <RingPressable
      accessibilityRole="button"
      accessibilityLabel={account.spoken}
      android_ripple={{
        color: withOpacity(pocket.ink, motion.stateLayer.pressed),
      }}
      ring={{ radius: corner.medium }}
      style={[styles.account, beforeOutline && tall && styles.tall]}
      onPress={() => openAccount(account.id)}
    >
      <Icon name={account.icon as SymbolName} color={pocket.pencil} />
      <View
        onLayout={(e) =>
          setTall(
            e.nativeEvent.layout.height >
              type.bodyLarge.lineHeight * fontScale * 1.5,
          )
        }
        style={[styles.values, stacked && styles.stacked]}
      >
        {/* FC-07: the name wraps, whole (not the amount; FY-01): one layout for every row. */}
        <Text
          style={[textStyle("bodyLarge"), { color: pocket.ink, flexShrink: 1 }]}
        >
          {account.name}
        </Text>
        <MoneyInText
          style={[amountTextStyle("body", "real", true), { color: pocket.ink }]}
        >
          {account.amount}
        </MoneyInText>
      </View>
      <Icon name="chevron_right" size={size.iconDense} color={pocket.pencil} />
    </RingPressable>
  );
}

/** The words after the loose amount, which is set on its own. */
function looseWords(account: Accounts[number]): string {
  return account.looseText.slice(formatMoney(account.loose).length);
}

export function ComptesSavings({
  accounts,
  onCreatePot,
  renderPot,
  onSheet,
}: Props) {
  const { pocket } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  if (!accounts.length) return <CreatePot onCreatePot={onCreatePot} />;
  return (
    <>
      {accounts.map((account, i) => (
        <View key={account.id} style={i > 0 && styles.nextAccount}>
          {accounts.length > 1 ? (
            <SavingsRow
              account={account}
              beforeOutline={!account.pots.length}
            />
          ) : null}
          {account.pots.length ? (
            <PotGrid pots={account.pots} renderPot={renderPot} />
          ) : (
            <CreatePot accountId={account.id} onCreatePot={onCreatePot} />
          )}
          {account.pots.length && account.loose !== 0 ? (
            <View style={[styles.loose, stacked && styles.stacked]}>
              <Text
                accessibilityLabel={account.looseSpoken}
                style={[styles.label, { color: pocket.pencil, flexShrink: 1 }]}
              >
                {account.loose > 0 ? (
                  <>
                    <MoneyInText
                      style={[
                        amountTextStyle("body", "real", true),
                        { color: pocket.ink },
                      ]}
                    >
                      {formatMoney(account.loose)}
                    </MoneyInText>
                    {looseWords(account)}
                  </>
                ) : (
                  <MoneyInText widenWith={styles.label}>
                    {account.looseText}
                  </MoneyInText>
                )}
              </Text>
              {account.allocate ? (
                <Button
                  variant="tonal"
                  label={copy.allocate}
                  onPress={() => onSheet({ kind: "allocate", id: account.id })}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  label: {
    ...textStyle("bodyMedium"),
    fontSize: objectType.labelLoose.fontSize,
  },
  center: { textAlign: "center" },
  create: { ...textStyle("titleMedium"), fontSize: 17 },
  empty: { flexDirection: "row", gap: space[4], alignItems: "center" },
  // The lock's `.pots+.srow`.
  nextAccount: { marginTop: space[2] },
  tall: { marginBottom: space[1] },
  outline: {
    width: 113,
    height: 84,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { gap: space[4], paddingTop: space[2] },
  row: { flexDirection: "row", alignItems: "flex-start" },
  grow: { flex: 1 },
  drawing: { height: 84, marginBottom: space[2] },
  balance: {
    ...amountTextStyle("pot", "real"),
    fontSize: objectType.sheetHero.fontSize,
    lineHeight: objectType.sheetHero.lineHeight,
    textAlign: "center",
  },
  fact: {
    ...textStyle("bodySmall"),
    fontSize: objectType.caption.fontSize,
    lineHeight: 18,
    textAlign: "center",
  },
  account: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.touchTarget,
    // One line of the name is the 48dp row as it was; a name on two keeps
    // the same air over and under it (FX-03).
    paddingVertical: (size.touchTarget - type.bodyLarge.lineHeight) / 2,
    gap: space[2],
  },
  values: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    // One anchor with the icon and the chevron: a two-line name's amount
    // sits on the block's middle, as web (FV-11).
    alignItems: "center",
    gap: space[2],
  },
  loose: {
    marginTop: space[3],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: size.touchTarget,
    gap: space[2],
  },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
});
