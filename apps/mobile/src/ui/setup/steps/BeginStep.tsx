// Step 6, _Ce qui reste à venir ce mois-ci_ (setup.md § Step 6; owner round
// 4, design §1.3), and the restart, which opens the same step: today's
// balances, each corrected by its `✎`; the month's dated lines from today on,
// ticked when they are still to come (those due today unticked, with their
// sentence), each amount changed for this month only by its `✎`; in the
// month's last days, the income already received for the next one. Pinned
// above the button, _Reste à dépenser aujourd’hui_ is the very command run in
// memory (`beginResult`), so it is Home's next figure. No _Passer_: untouched,
// the step is right for most. A restart's button is _Repartir d’aujourd’hui_,
// and its snackbar's _Annuler_ gives the old figure back.
import {
  type BeginStep as BeginPreview,
  beginPreview,
  beginResult,
  beginStrip,
  type Cents,
  FIRST_MONTH_COPY as F,
  type LocalState,
  newId,
  SCHEMA_MESSAGES,
  spokenMoney,
} from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { correctedNow } from "@/data/today";
import { potChipLabel } from "../../add/pot-payment";
import { stacksAt } from "../../font-scale";
import { textStyle } from "../../fonts";
import { noteOwnChange } from "../../own-change";
import { PLAN_COPY } from "../../plan/copy";
import { localApi as api, useStoreView } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { MoneyText } from "../../pocket/MoneyText";
import { ResultStrip } from "../../pocket/ResultStrip";
import { settle } from "../../settle";
import { AmountField } from "../../system/AmountField";
import { Checkbox } from "../../system/Checkbox";
import { CrossFade } from "../../system/CrossFade";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { haptic } from "../../system/haptics";
import { IconButton } from "../../system/IconButton";
import { RowMotion } from "../../system/RowMotion";
import { useSnackbar } from "../../system/snackbar";
import { useTheme } from "../../theme";
import {
  amountOf,
  type BeginDraft,
  balanceOf,
  beginBody,
  beginTotal,
  emptyDraft,
  isReceived,
  isTicked,
  leaveDraft,
  lineText,
  receivedAmount,
  tickedAmounts,
  typeBalance,
  withEntry,
} from "../begin";
import { SETUP_COPY as C } from "../copy";
import { useSetupDraft } from "../drafts";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";

/** The preview writes nothing: any id does. */
const PREVIEW_DEVICE = newId();

/** The amount being changed: a balance, a line's or an early income's. */
type Editing = {
  title: string;
  label: string;
  value: Cents;
  balance?: boolean;
  allowZero: boolean;
  save: (cents: Cents) => void;
};

export function BeginStep() {
  const { colors } = useTheme();
  const { today, restart } = useSetup();
  const snackbar = useSnackbar();
  const { busy, advance, errorBox } = useSetupNav();
  // Kept while in setup (Back, then this step again).
  const [kept, setKept] = useSetupDraft("begin", !restart);
  const draft = kept ?? emptyDraft;
  const [editing, setEditing] = useState<Editing | null>(null);
  const build = useCallback(
    (state: LocalState) => {
      const now = correctedNow().toISOString();
      const step = beginPreview(state, today, now);
      const body = beginBody(step, draft);
      const ctx = { today, now, deviceId: PREVIEW_DEVICE, newId };
      return {
        step,
        body,
        result: beginResult(state, body, ctx, tickedAmounts(step, draft)),
      };
    },
    [today, draft],
  );
  const view = useStoreView(build);
  // What is on screen now: _Réessayer_ runs the first press's save again, and
  // an amount may have been corrected since.
  const latest = useRef(view);
  latest.current = view;
  useEffect(
    () => () => {
      const left = latest.current?.step;
      if (left) setKept((now) => now && leaveDraft(left, now));
    },
    [setKept],
  );
  const saving = busy !== null;
  if (!view) return null;
  const { step, body, result } = view;
  const failed = (error: unknown) =>
    snackbar.show({ message: writeErrorMessage(error) });
  const sayRestarted = () =>
    snackbar.show({
      message: F.restarted,
      action: {
        label: F.undo,
        onPress: () => settle(api.monthUndoRestart(), { failed }),
      },
    });
  // Kept here until _Commencer_: no write says the change is their own.
  const correct = (next: (now: BeginDraft) => BeginDraft) => {
    noteOwnChange();
    setKept((now) => next(now ?? emptyDraft));
  };
  const change = (patch: Partial<BeginDraft>) =>
    correct((now) => ({ ...now, ...patch }));

  return (
    <StepLayout
      // Nothing to tick: the sentence that says so, or none while the spending
      // lines' own row says what is still planned.
      help={
        step.lines.length > 0
          ? undefined
          : result.planned > 0
            ? null
            : F.nothingLeft
      }
      errorBox={errorBox}
      bottom={
        <>
          <ResultStrip
            {...beginStrip(result.left)}
            kind="real"
            size="display"
          />
          <StepButtons
            busy={busy}
            label={restart ? F.restart : undefined}
            onContinue={() =>
              void advance("continue", async () => {
                await api.monthBegin({ body: latest.current?.body ?? body });
                setKept(() => null);
                if (restart) sayRestarted();
              })
            }
          />
        </>
      }
    >
      <View style={styles.list}>
        <Figure name={F.balances} cents={beginTotal(step, draft)} heading />
        <RowMotion scope="accounts">
          {step.accounts.map((a) => (
            <Figure
              key={a.id}
              name={a.name}
              cents={balanceOf(a, draft)}
              action={
                <IconButton
                  icon="edit"
                  label={F.editBalance(a.name)}
                  disabled={saving}
                  onPress={() =>
                    setEditing({
                      title: a.name,
                      label: C.balanceToday,
                      value: balanceOf(a, draft),
                      balance: true,
                      allowZero: true,
                      save: (cents) =>
                        correct((now) => typeBalance(now, a.id, cents)),
                    })
                  }
                />
              }
            />
          ))}
          {step.alreadyCounted === 0 ? null : (
            <Figure
              key="counted"
              name={F.alreadyCounted(step.nextMonth)}
              cents={-step.alreadyCounted}
              signed
            />
          )}
        </RowMotion>
      </View>
      {step.lines.length > 0 || result.planned > 0 ? (
        <View style={styles.list}>
          <RowMotion scope="lines">
            {step.lines.map((l) => {
              const ticked = isTicked(l, draft);
              const amount = amountOf(l, draft);
              return (
                <CheckRow
                  key={l.lineId}
                  label={lineText(l)}
                  cents={l.kind === "income" ? amount : -amount}
                  checked={ticked}
                  disabled={saving}
                  supportingText={
                    l.dueToday && !ticked ? F.dueToday : undefined
                  }
                  onChange={(on) =>
                    change({ ticks: withEntry(draft.ticks, l.lineId, on) })
                  }
                  editLabel={F.editAmount(l.name)}
                  onEdit={() =>
                    setEditing({
                      title: F.amountTitle(l.name),
                      label: PLAN_COPY.amount,
                      value: amount,
                      allowZero: true,
                      save: (cents) =>
                        change({
                          amounts: withEntry(draft.amounts, l.lineId, cents),
                        }),
                    })
                  }
                />
              );
            })}
            {/* Not lines to tick: what Home counts too, so the rows add up to
              the pinned figure. */}
            {result.pots.map((pot) => (
              <Figure
                key={pot.id}
                name={potChipLabel(pot.name)}
                cents={pot.amount}
                signed
                planned
              />
            ))}
            {result.planned > 0 ? (
              <Figure
                key="planned"
                name={F.stillPlanned}
                cents={-result.planned}
                signed
                planned
              />
            ) : null}
          </RowMotion>
        </View>
      ) : null}
      {step.early.length > 0 ? (
        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[textStyle("titleMedium"), { color: colors.onSurface }]}
          >
            {F.early(step.nextMonth)}
          </Text>
          <View style={styles.list}>
            <RowMotion scope="early">
              {step.early.map((e) => {
                const received = isReceived(e, draft);
                const amount = receivedAmount(e, draft);
                return (
                  <CheckRow
                    key={e.lineId}
                    label={lineText(e)}
                    cents={amount}
                    unsigned
                    real={received}
                    checked={received}
                    disabled={saving}
                    onChange={(on) =>
                      change({ early: withEntry(draft.early, e.lineId, on) })
                    }
                    editLabel={F.editAmount(e.name)}
                    onEdit={() =>
                      setEditing({
                        title: e.name,
                        label: PLAN_COPY.amount,
                        value: amount,
                        allowZero: false,
                        save: (cents) =>
                          change({
                            earlyAmounts: withEntry(
                              draft.earlyAmounts,
                              e.lineId,
                              cents,
                            ),
                          }),
                      })
                    }
                  />
                );
              })}
            </RowMotion>
          </View>
        </View>
      ) : null}
      {editing ? (
        <AmountSheet editing={editing} onClose={() => setEditing(null)} />
      ) : null}
    </StepLayout>
  );
}

/** The total, an account's balance, what January already counts, a pot pays or the lines still plan: one stop, then its `✎`. */
function Figure({
  name,
  cents,
  heading = false,
  signed = false,
  planned = false,
  action,
}: {
  name: string;
  cents: Cents;
  heading?: boolean;
  signed?: boolean;
  /** Pencil, and said _prévus_. */
  planned?: boolean;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  // From 130 % the figure goes under the name, so neither is cut (G-32).
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const sign = signed ? "ledger" : "negativeOnly";
  return (
    <View style={styles.row}>
      <View
        accessible
        accessibilityLabel={`${name}, ${spokenMoney(cents, { sign, planned })}`}
        style={[styles.figure, stacked ? styles.stacked : null]}
      >
        <Text
          style={[
            textStyle(heading ? "titleMedium" : "bodyLarge"),
            stacked ? null : styles.name,
            { color: colors.onSurface },
          ]}
        >
          {name}
        </Text>
        <CrossFade value={cents} align={stacked ? "start" : "end"}>
          <MoneyText
            cents={cents}
            kind={planned ? "planned" : "real"}
            sign={sign}
            strong={heading}
          />
        </CrossFade>
      </View>
      {action ?? <View style={styles.noAction} />}
    </View>
  );
}

/** A line to come, or an income received early: the box, its amount, its `✎`. */
function CheckRow({
  label,
  cents,
  unsigned = false,
  real = false,
  checked,
  disabled,
  supportingText,
  onChange,
  editLabel,
  onEdit,
}: {
  label: string;
  /** As money moves: negative out. */
  cents: Cents;
  unsigned?: boolean;
  real?: boolean;
  checked: boolean;
  disabled: boolean;
  supportingText?: string;
  onChange: (checked: boolean) => void;
  editLabel: string;
  onEdit: () => void;
}) {
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const figure = (
    // Not a stop of its own: the checkbox's label says it (MP-A3).
    <CrossFade value={cents} align={stacked ? "start" : "end"}>
      <MoneyText
        cents={cents}
        kind={real ? "real" : "planned"}
        sign={unsigned ? "none" : "ledger"}
        importantForAccessibility="no"
      />
    </CrossFade>
  );
  return (
    <Checkbox
      label={label}
      accessibilityLabel={`${label}, ${spokenMoney(Math.abs(cents), { planned: !real })}`}
      checked={checked}
      disabled={disabled}
      supportingText={supportingText}
      onChange={onChange}
      detail={stacked ? figure : undefined}
      trailing={
        <View style={styles.trailing}>
          {stacked ? null : figure}
          <IconButton
            icon="edit"
            label={editLabel}
            disabled={disabled}
            onPress={onEdit}
          />
        </View>
      }
    />
  );
}

/** One amount, in the form sheet every `✎` of setup opens. Nothing is stored before _Commencer_. */
function AmountSheet({
  editing,
  onClose,
}: {
  editing: Editing;
  onClose: () => void;
}) {
  const [cents, setCents] = useState<Cents | null>(editing.value);
  const [typing, setTyping] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = (close: () => void) => {
    if (cents === null) {
      haptic("reject");
      setError(typing ?? SCHEMA_MESSAGES.amountMissing);
      return;
    }
    editing.save(cents);
    close();
  };
  return (
    <FormSheet
      title={editing.title}
      dirty={cents !== editing.value}
      onClose={onClose}
      action={(close) => (
        <SheetButton label={C.save} onPress={() => save(close)} />
      )}
    >
      <AmountField
        label={editing.label}
        value={cents}
        allowZero={editing.allowZero}
        allowNegative={editing.balance}
        errorText={error}
        onChange={(next, message) => {
          setCents(next);
          setTyping(message);
          setError(null);
        }}
      />
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[2] },
  // The rows' own padding and the boxes' 48dp target reach the screen's edge.
  list: { marginHorizontal: -space[4] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listOneLine,
    paddingStart: space[4],
  },
  figure: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: space[2],
  },
  stacked: { flexDirection: "column", alignItems: "flex-start", gap: 0 },
  name: { flex: 1 },
  // The `✎`'s width, so every figure ends on the same column.
  noAction: { width: size.touchTarget },
  trailing: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
