import { formatMoney, formatMonth } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { Fragment, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { amountTextStyle, objectTextStyle, textStyle } from "../fonts";
import { MoneyInText } from "../pocket/MoneyInText";
import { Button } from "../system/Button";
import { CrossFade } from "../system/CrossFade";
import { IconButton } from "../system/IconButton";
import { OverflowMenu } from "../system/OverflowMenu";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { SegmentedButtons } from "../system/SegmentedButtons";
import { useTheme } from "../theme";
import type { ComptesBar, ComptesSectionsProps } from "./ComptesSections";
import { useSubjectItems } from "./hold-menu";
import { openActivityHistory, openLineEditor } from "./routes";

type Debt = ComptesBar["row"];
type Actions = Pick<
  ComptesSectionsProps,
  "onSheet" | "onKeepPayment" | "keeping"
>;
type Props = Actions &
  Pick<
    ComptesSectionsProps,
    "openLoan" | "focusLoan" | "onToggleLoan" | "renderBar"
  > & { rows: Debt[] };

export function ComptesDebts({
  rows,
  openLoan,
  focusLoan,
  onToggleLoan,
  renderBar,
  ...actions
}: Props) {
  return (
    <View style={styles.list}>
      <RowMotion scope="debts">
        {rows.map((row) => {
          const open = openLoan === row.id;
          return (
            <Fragment key={row.id}>
              {renderBar({
                row,
                open,
                focus: open && focusLoan === row.id,
                onToggle: () => onToggleLoan(row.id),
                // A bar can retain its hidden measuring panel after closing.
                // Only the open visit may keep a local trial or a native menu.
                children: (
                  <PaymentPanel
                    key={open ? "open" : "measure"}
                    row={row}
                    {...actions}
                  />
                ),
              })}
            </Fragment>
          );
        })}
      </RowMotion>
    </View>
  );
}

function PaymentPanel({
  row,
  onSheet,
  onKeepPayment,
  keeping,
}: Actions & { row: Debt }) {
  const { pocket } = useTheme();
  const [menu, setMenu] = useState(false);
  const items = useSubjectItems();
  const act = ({ kind, id }: Debt["actions"][number]) => {
    switch (kind) {
      case "correct":
        return onSheet({ kind: "correct", id });
      case "payments":
        return openActivityHistory({ kind: "line", id });
      case "line":
        return openLineEditor(id);
    }
  };
  const words = [styles.words, { color: pocket.pencil }];
  const [before, after] = row.remainingLabel?.split(row.amount) ?? [];
  return (
    <View style={styles.panel}>
      {row.remainingLabel ? (
        <CrossFade value={row.remainingLabel} quiet>
          <Text style={words}>
            {before}
            <MoneyInText
              style={[amountTextStyle("title", "real"), { color: pocket.ink }]}
            >
              {row.amount}
            </MoneyInText>
            {after}
          </Text>
        </CrossFade>
      ) : null}
      {row.countLabel ? (
        <CrossFade value={row.countLabel} quiet>
          <Text style={words}>{row.countLabel}</Text>
        </CrossFade>
      ) : null}
      <Trial
        key={row.payment}
        row={row}
        keeping={keeping}
        onKeep={onKeepPayment}
      />
      {row.discrepancyLabel ? (
        <Text style={words}>{row.discrepancyLabel}</Text>
      ) : null}
      <View style={styles.actions}>
        {row.actions.map((action) => (
          <Button
            key={action.kind}
            variant={action.kind === "payments" ? "text" : "tonal"}
            label={action.label}
            onPress={() => act(action)}
          />
        ))}
        {row.menuLabel && items ? (
          <View style={styles.menu}>
            <IconButton
              icon="more_vert"
              label={row.menuLabel}
              onPress={() => setMenu(true)}
            />
            {menu ? (
              <OverflowMenu
                open={menu}
                onClose={() => setMenu(false)}
                anchor={styles.anchor}
                groups={items({ kind: "loan", id: row.id })}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** The engine owns the dates, payments already made and plan overrides.
 * A trial is local to the panel. It cannot change the real bar or the plan. */
function Trial({
  row,
  keeping,
  onKeep,
}: {
  row: Debt;
  keeping: boolean;
  onKeep: Actions["onKeepPayment"];
}) {
  const { pocket } = useTheme();
  const [extra, setExtra] = useState("0");
  const trial = row.trials.find((t) => String(t.extra) === extra);
  const keep = trial?.keep;
  const [first, second] = row.trials;
  const result = trial?.result ?? row.result;
  const month = trial?.end ?? row.end;
  const date = month ? formatMonth(month, "short") : null;
  const [before, after] = date && result ? result.split(date) : [];
  const words = [styles.words, { color: pocket.pencil }];
  const option = (t: Debt["trials"][number]) => ({
    value: String(t.extra),
    label: t.paymentLabel ?? formatMoney(t.payment),
  });
  const base = { value: "0", label: row.paymentLabel ?? "" };
  return (
    <>
      {row.trialPrompt && row.paymentLabel && first ? (
        <>
          <Text style={words}>{row.trialPrompt}</Text>
          <SegmentedButtons
            label={row.trialPrompt}
            value={trial ? extra : "0"}
            onChange={setExtra}
            options={
              second
                ? [base, option(first), option(second)]
                : [base, option(first)]
            }
          />
        </>
      ) : null}
      {result ? (
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={trial?.spoken ?? row.resultSpoken ?? undefined}
        >
          {/* One figure per trial, in place: the panel follows its height. */}
          <CrossFade value={`${result} ${trial?.note ?? ""}`} quiet>
            <Text style={words}>
              {date && after !== undefined ? (
                <>
                  {before}
                  <Text
                    style={[textStyle("titleSmall"), { color: pocket.ink }]}
                  >
                    {date}
                  </Text>
                  {after}
                </>
              ) : (
                result
              )}
            </Text>
            {trial ? (
              <Text style={[textStyle("bodySmall"), { color: pocket.pencil }]}>
                {trial.note}
              </Text>
            ) : null}
          </CrossFade>
        </View>
      ) : null}
      <Reveal open={Boolean(keep)}>
        {keep ? (
          <View style={styles.keep}>
            <Button
              variant="tonal"
              label={keep.label}
              accessibilityLabel={keep.spoken}
              loading={keeping}
              onPress={() =>
                onKeep(row.id, keep.save.id, keep.save.body.amount)
              }
            />
          </View>
        ) : null}
      </Reveal>
    </>
  );
}

const styles = StyleSheet.create({
  list: { marginVertical: -size.spendingBarGap / 2 },
  panel: {
    gap: space[2],
  },
  words: objectTextStyle("labelLoose"),
  actions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: space[1],
  },
  menu: { marginStart: "auto" },
  keep: { flexDirection: "row" },
  anchor: { top: size.touchTarget, right: 0, width: size.touchTarget },
});
