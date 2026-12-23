import {
  type Cents,
  type ComptesPot,
  type ComptesView,
  COMPTES_COPY as copy,
  type Id,
} from "@pocket/shared";
import { corner, motion, objectType, size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { stacksAt } from "../font-scale";
import { amountTextStyle, objectTextStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { Arrive } from "../system/Arrive";
import { CrossFade } from "../system/CrossFade";
import { Icon } from "../system/Icon";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import { withOpacity } from "../theme-map";
import type { AccountSheetRequest } from "./BalanceSheet";
import { ComptesDebts } from "./ComptesDebts";
import { ComptesSavings } from "./ComptesSavings";
import { useHoldMenu } from "./hold-menu";
import { openAccount } from "./routes";

export type ComptesBar = {
  row: NonNullable<ComptesView["debts"]>["rows"][number];
  open: boolean;
  focus: boolean;
  onToggle: () => void;
  children: ReactNode;
};

export type ComptesSectionsProps = {
  view: ComptesView;
  openLoan: Id | null;
  focusLoan?: Id | null;
  onToggleLoan: (id: Id) => void;
  onCreatePot: (accountId?: Id) => void;
  /** Keeps the payment just tried on a loan's line. */
  onKeepPayment: (loan: Id, lineId: Id, amount: Cents) => void;
  keeping: boolean;
  onSheet: (request: AccountSheetRequest) => void;
  renderPot: (pot: ComptesPot) => ReactNode;
  renderBar: (props: ComptesBar) => ReactNode;
};

function TotalHeading({
  title,
  total,
  account,
}: {
  title: string;
  total: ComptesView["savings"]["total"] | null;
  account?: ComptesView["savings"]["accounts"][number];
}) {
  const { pocket } = useTheme();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const content = (
    <>
      <View style={styles.names}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: pocket.ink }]}
        >
          {title}
        </Text>
        {account ? (
          <Text style={[styles.name, { color: pocket.pencil }]}>
            {account.name}
          </Text>
        ) : null}
      </View>
      {total ? (
        <CrossFade value={total.text} align={stacked ? "start" : "end"}>
          <MoneyInText style={[styles.total, { color: pocket.ink }]}>
            {total.text}
          </MoneyInText>
        </CrossFade>
      ) : null}
    </>
  );
  const style = [styles.heading, stacked && styles.stacked];
  const { hold, menu } = useHoldMenu(
    account ? { kind: "account", id: account.id } : null,
  );
  if (!account)
    return (
      <View
        style={style}
        accessible
        accessibilityRole="header"
        accessibilityLabel={total ? `${title}, ${total.spoken}` : title}
      >
        {content}
      </View>
    );
  return (
    <View>
      <RingPressable
        {...hold}
        accessibilityLabel={`${title}, ${account.spoken}`}
        accessibilityRole="button"
        ring={{ radius: corner.medium }}
        android_ripple={{
          color: withOpacity(pocket.ink, motion.stateLayer.pressed),
        }}
        onPress={() => openAccount(account.id)}
        style={styles.link}
      >
        <View style={[style, styles.grow]}>{content}</View>
        {/* On the total's line: both centred in the 48 dp (AM12). */}
        <View testID="heading-chevron" style={styles.chevron}>
          <Icon
            name="chevron_right"
            size={size.iconDense}
            color={pocket.pencil}
          />
        </View>
      </RingPressable>
      {menu}
    </View>
  );
}

/** Mount inside the screen's existing gutters. No combined "net" amount. */
export function ComptesSections(props: ComptesSectionsProps) {
  const {
    view: { savings, debts },
    renderPot,
    onCreatePot,
    ...actions
  } = props;
  const { accounts } = savings;
  return (
    <RowMotion scope="sections">
      <Arrive key="savings" index={1} style={styles.section}>
        <TotalHeading
          title={copy.savings}
          total={accounts.length ? savings.total : null}
          account={accounts.length === 1 ? accounts[0] : undefined}
        />
        <ComptesSavings
          accounts={accounts}
          onCreatePot={onCreatePot}
          renderPot={renderPot}
          onSheet={actions.onSheet}
        />
      </Arrive>
      {debts ? (
        <Arrive key="debts" index={2} style={styles.section}>
          <TotalHeading title={copy.loans} total={debts.total} />
          <ComptesDebts {...actions} rows={debts.rows} />
        </Arrive>
      ) : null}
    </RowMotion>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space[5] },
  grow: { flex: 1 },
  heading: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
    flexWrap: "wrap",
    // Wrapped lines default to the top of the 48 dp; the chevron beside
    // sits in its middle (AM12).
    alignContent: "center",
  },
  names: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    flexShrink: 1,
    columnGap: space[2],
  },
  title: objectTextStyle("sectionTitle"),
  name: {
    ...textStyle("bodyMedium"),
    fontSize: objectType.labelLoose.fontSize,
    flexShrink: 1,
  },
  total: amountTextStyle("ticket", "real"),
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    alignContent: "flex-start",
    gap: 0,
    paddingVertical: space[2],
  },
  chevron: { height: size.touchTarget, justifyContent: "center" },
  link: {
    minHeight: size.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    borderRadius: corner.medium,
  },
});
