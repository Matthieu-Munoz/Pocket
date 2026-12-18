import {
  ApiError,
  activityEditPreview,
  addDays,
  budgetMonthOf,
  type CommandOf,
  capitalize,
  ERROR_MESSAGES,
  EXPENSE_NAME_MAX,
  formatMoney,
  type Id,
  type LocalState,
  monthWords,
  type Transaction,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { accountsFrom } from "@/data/accounts-data";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import {
  countsForChoices,
  type Draft,
  dateChoice,
  effectiveCountsFor,
  isDirty,
  lineFits,
  pickDate,
  setRefund,
  setTransferEnd,
  setType,
} from "../add/draft";
import { EmojiSheet } from "../add/EmojiSheet";
import {
  accountOptions,
  readEndValue,
  transferEnds,
  withTypedTag,
} from "../add/lines";
import { potChoices, potLocked } from "../add/pot-payment";
import { DateSheet } from "../add/sheets";
import { stacksAt } from "../font-scale";
import { amountFamily, textStyle } from "../fonts";
import { useTodayBundle } from "../home/store-data";
import { writes } from "../home/writes";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad, useKeypadAmount } from "../objects/SheetKeypad";
import { MoreOptions } from "../plan/PlanEditorParts";
import { rulesOrDefault } from "../plan/plan-data";
import { MoneyInText } from "../pocket/MoneyInText";
import { settle } from "../settle";
import { sharedMonth } from "../shared-month";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { DiscardDialog } from "../system/ConfirmDialog";
import { FormSheet } from "../system/FormSheet";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { IconButton } from "../system/IconButton";
import { InfoSheet } from "../system/InfoSheet";
import {
  BAR_MENU_ANCHOR,
  type MenuItem,
  OverflowMenu,
} from "../system/OverflowMenu";
import { RingPressable } from "../system/RingPressable";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { LineChoices, lineItems } from "./ActivityChoices";
import { useSearchBack } from "./back";
import { ACTIVITY_COPY as C } from "./copy";
import { activityRow, type RowContext, rowContext } from "./days";
import { transactionDetail } from "./detail";
import { editorBody, editorStart, openingEntry } from "./edit-model";
import { activityReturn, closeActivitySearch } from "./session";

const full = { centsMode: "always" } as const;
type Action = CommandOf<"transaction.activity">["action"];
const reason = (error: unknown) =>
  error instanceof ApiError ? error.message : ERROR_MESSAGES.network;

export function TransactionEditor({
  transaction,
  data,
  leave,
  onDelete,
  children,
}: {
  transaction: Transaction;
  data: LocalData;
  leave: () => void;
  onDelete: () => void;
  children?: ReactNode;
}) {
  const { pocket } = useTheme();
  const insets = useSafeAreaInsets();
  const today = deviceToday();
  const [tx] = useState(transaction);
  const [editingAmount, focusAmount] = useState(false);
  const ctx = useMemo(
    () => ({
      ...data,
      rules: rulesOrDefault(data.rules, today),
      defaultAccountId: data.settings.defaultAccountId,
    }),
    [data, today],
  );
  const rows = useMemo(() => rowContext(ctx, today), [ctx, today]);
  const [start] = useState(() => editorStart(tx, ctx));
  const [draft, setDraft] = useState(start);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [menu, showMenu] = useState(false);
  const [more, setMore] = useState(false);
  const [sheet, open] = useState<"date" | "tags" | "emoji" | "split" | null>(
    null,
  );
  const [discard, ask] = useState<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tag, typeTag] = useState("");
  const snackbar = useSnackbar();
  const dirty = isDirty(draft, start);
  const protect = (fn: () => void) => {
    if (!writing.current) {
      if (dirty) ask(() => fn);
      else fn();
    }
  };
  const back = () => protect(leave);
  useSearchBack(back);
  const update = (patch: Partial<Draft>) => {
    if (!writing.current) {
      setError(null);
      setDraft((d) => ({ ...d, ...patch }));
    }
  };
  const save = useMemo(() => editorBody(draft, ctx, tx), [draft, ctx, tx]);
  const preview = useTodayBundle(
    useCallback(
      (state: LocalState) =>
        save.body ? activityEditPreview(state, today, tx, save.body) : null,
      [save, today, tx],
    ),
  );
  const title = activityRow(tx, rows).primary;
  const commit = (action: Action) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(null);
    settle(
      writes.run<"transaction.activity">({
        type: "transaction.activity",
        transaction: tx,
        action,
      }),
      {
        failed: (e) => {
          setError(reason(e));
          setBusy(false);
          writing.current = false;
          open(null);
          haptic("reject");
        },
        done: ({ result }) => {
          haptic("confirm");
          const repeat = action.kind === "repeat";
          if (repeat) {
            closeActivitySearch();
            sharedMonth.set(null);
          }
          const event = { id: repeat ? result.transaction.id : tx.id, repeat };
          activityReturn.set(event);
          // The tint must not replay if a query later brings this row back.
          setTimeout(() => {
            if (activityReturn.get() === event) activityReturn.set(null);
          }, motion.budget.plan * 2);
          const dest = result.transaction.lineId
            ? rows.lines.get(result.transaction.lineId)?.name
            : null;
          const message = repeat
            ? `${title}, ${formatMoney(tx.amount)} aujourd’hui`
            : action.kind === "split"
              ? `${formatMoney(action.amount)} ${dest ? `dans ${dest}` : "hors plan"}`
              : tx.type === "expense" &&
                  tx.lineId !== result.transaction.lineId &&
                  result.transaction.type === "expense"
                ? dest
                  ? `Dépense rangée dans ${dest}`
                  : "Dépense hors plan"
                : "Modification enregistrée";
          leave();
          snackbar.show({
            message,
            action: {
              label: C.undo,
              onPress: () =>
                settle(
                  writes.run<"transaction.activity">({
                    type: "transaction.activity",
                    transaction: result.transaction,
                    action: result.undo,
                  }),
                  { failed: (e) => snackbar.show({ message: reason(e) }) },
                ),
            },
          });
        },
      },
    );
  };
  const line = tx.lineId ? rows.lines.get(tx.lineId) : null;
  const limited = openingEntry(tx, ctx);
  const daily =
    tx.type === "expense" && (!tx.lineId || line?.kind === "spending");
  const locked = potLocked(tx, data.pendingTransfers);
  const menuItems: MenuItem[] = [];
  if (
    daily &&
    !tx.beforePocket &&
    !line?.archivedAt &&
    !rows.accounts.get(tx.accountId)?.archivedAt
  )
    menuItems.push({
      label: "Refaire aujourd’hui",
      onPress: () => protect(() => commit({ kind: "repeat" })),
    });
  if (
    daily &&
    !tx.beforePocket &&
    !locked &&
    tx.amount > 1 &&
    (tx.lineId || lineItems(data.lines, rows).length)
  )
    menuItems.push({
      label: "Séparer une partie",
      onPress: () => protect(() => open("split")),
    });
  const removeItem: MenuItem = {
    label: C.remove,
    onPress: () => protect(onDelete),
    danger: true,
  };
  const selected = draft.lineId ? rows.lines.get(draft.lineId) : null;
  const offer =
    !tx.lineId &&
    draft.type === "expense" &&
    lineItems(data.lines, rows).length > 0;
  const current = budgetMonthOf(today, ctx.rules);
  const month = effectiveCountsFor(draft, ctx);
  const closed = data.closes.some((c) => c.month === month && !c.reopenedAt);
  const pots = potChoices(
    accountsFrom(data, true).pots,
    data.pendingTransfers,
    tx.id,
  );
  const ends = transferEnds(data.accounts, data.pots);
  const types = ["Dépense", "Remboursement", "Revenu"];
  const choices = data.lines.filter(
    (l) =>
      !l.archivedAt &&
      lineFits(l, draft.type) &&
      (draft.type !== "transfer" || l.potId === draft.toPotId),
  );
  const body = [textStyle("bodyLarge"), { color: pocket.ink }];
  const sub = [textStyle("bodyLarge"), { color: pocket.pencil }];
  const next = selected?.kind === "spending" ? preview?.line : null;
  const wide = stacksAt(useWindowDimensions().fontScale);
  const unplanned = "Hors plan";
  const transfer = draft.type === "transfer";
  const forecast = preview?.forecast;
  const pickLine = (id: Id | null) => {
    haptic("segmentTick");
    update({ lineId: id });
  };
  const close = () => {
    open(null);
    typeTag("");
  };
  return (
    <View style={styles.screen}>
      <Screen
        title={title}
        onBack={back}
        actions={
          <IconButton
            icon="more_vert"
            label={C.moreActions}
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss();
              showMenu(true);
            }}
          />
        }
      >
        <ScreenScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <View style={styles.amount}>
            <TextInput
              value={draft.amount}
              accessibilityLabel="Montant en euros"
              keyboardType="decimal-pad"
              selectTextOnFocus={!editingAmount}
              onFocus={() => focusAmount(true)}
              onBlur={() => focusAmount(false)}
              editable={!busy}
              onChangeText={(v) => update({ amount: v.replace(".", ",") })}
              style={[
                styles.figure,
                {
                  fontSize: draft.amount.length > 6 || wide ? 34 : 52,
                  color: pocket.ink,
                },
              ]}
            />
            <Text
              style={{
                fontSize: 30,
                fontFamily: amountFamily("real", true),
                color: pocket.ink,
              }}
            >
              {" "}
              €
            </Text>
          </View>
          {closed ? (
            <Text style={sub}>
              {capitalize(monthWords(month, current))} est clôturé. Une
              différence comptera en {monthWords(current, current)}.
            </Text>
          ) : null}
          {limited ? <Text style={sub}>{C.beforePocket}</Text> : null}
          {next && selected && !closed && !draft.paidFromPotId ? (
            <Text style={[sub, styles.note]}>
              {selected.name} · {next.remaining < 0 ? "" : "il reste "}
              <MoneyInText
                style={[textStyle("titleMedium"), { color: pocket.ink }]}
              >
                {formatMoney(Math.abs(next.remaining))}
              </MoneyInText>
              {next.remaining < 0 ? " de trop" : ""} sur{" "}
              <MoneyInText widenWith={sub}>
                {formatMoney(next.planned)}
              </MoneyInText>
            </Text>
          ) : null}
          {offer ? (
            <View style={{ marginBottom: space[4] }}>
              {!selected ? (
                <Text style={[sub, styles.note]}>
                  Hors plan. Dans quelle ligne la ranger ?
                </Text>
              ) : null}
              <LineChoices
                lines={data.lines}
                ctx={rows}
                selected={draft.lineId}
                disabled={busy}
                onPick={pickLine}
              />
            </View>
          ) : null}
          {transfer ? (
            <Text style={[sub, styles.note]}>
              D’un compte à l’autre, ce n’est pas une dépense.
            </Text>
          ) : null}
          {!limited && !transfer ? (
            <Field title="Nom">
              <TextInput
                accessibilityLabel="Nom"
                editable={!busy}
                placeholder="Facultatif"
                placeholderTextColor={pocket.pencil}
                value={draft.name}
                onChangeText={(name) => update({ name })}
                maxLength={EXPENSE_NAME_MAX}
                style={[
                  body,
                  { flex: 1, minHeight: size.touchTarget, padding: 0 },
                ]}
              />
            </Field>
          ) : null}
          {!offer && (!transfer || choices.length || selected) ? (
            <Pick
              title="Ligne"
              value={selected?.name ?? unplanned}
              options={[...choices, { id: "", name: unplanned }]}
              onPick={(id) => pickLine(id ? (id as Id) : null)}
            />
          ) : null}
          {!limited ? (
            <>
              <Field
                title="Date"
                value={dateChoice(draft.date, today).label}
                onPress={() => open("date")}
              />
              {transfer ? (
                (["from", "to"] as const).map((end) => {
                  const from = end === "from";
                  const account = from ? draft.accountId : draft.toAccountId;
                  const pot = from ? draft.fromPotId : draft.toPotId;
                  return (
                    <Pick
                      key={end}
                      title={from ? "Depuis" : "Vers"}
                      value={
                        (pot
                          ? rows.pots.get(pot)?.name
                          : account
                            ? rows.accounts.get(account)?.name
                            : null) ?? "Choisir"
                      }
                      options={ends.map((e) => ({
                        id: e.value,
                        name: e.label,
                      }))}
                      onPick={(id) =>
                        update(
                          setTransferEnd(
                            { ...draft, lineId: from ? draft.lineId : null },
                            end,
                            readEndValue(id),
                          ),
                        )
                      }
                    />
                  );
                })
              ) : (
                <Pick
                  title="Compte"
                  value={
                    draft.accountId
                      ? (rows.accounts.get(draft.accountId)?.name ?? "Choisir")
                      : "Choisir"
                  }
                  options={accountOptions(data.accounts)}
                  onPick={(id) => update({ accountId: id as Id })}
                />
              )}
              <Field
                title="Étiquette"
                value={draft.tags.join(", ") || "Aucune"}
                onPress={() => open("tags")}
              />
              <MoreOptions open={more} onOpen={setMore} />
              {more ? (
                <>
                  <Pick
                    title="Compte pour"
                    value={capitalize(monthWords(month, current))}
                    options={countsForChoices(draft, ctx).map((id) => ({
                      id,
                      name: capitalize(monthWords(id, current)),
                    }))}
                    onPick={(v) => update({ countsFor: v as typeof month })}
                  />
                  {!transfer &&
                  draft.type === "expense" &&
                  !draft.refund &&
                  (pots.length || draft.paidFromPotId) ? (
                    <Pick
                      title="Payée avec"
                      value={
                        draft.paidFromPotId
                          ? (rows.pots.get(draft.paidFromPotId)?.name ??
                            "La poche")
                          : "Le compte"
                      }
                      options={[{ id: "", name: "Le compte" }, ...pots]}
                      disabled={locked}
                      onPick={(id) =>
                        update({ paidFromPotId: id ? (id as Id) : null })
                      }
                    />
                  ) : null}
                  {!transfer ? (
                    <>
                      <Pick
                        title="Type"
                        value={
                          draft.type === "income"
                            ? "Revenu"
                            : draft.refund
                              ? "Remboursement"
                              : "Dépense"
                        }
                        options={types.map((t) => ({ name: t, id: t }))}
                        disabled={locked}
                        onPick={(t) =>
                          update(
                            setRefund(
                              setType(
                                draft,
                                t === "Revenu" ? "income" : "expense",
                                ctx,
                              ),
                              t === "Remboursement",
                            ),
                          )
                        }
                      />
                      <Field
                        title="Émoji"
                        value={draft.emoji ?? "Aucun"}
                        onPress={() => open("emoji")}
                      />
                    </>
                  ) : null}
                  <Field title="Note">
                    <TextInput
                      multiline
                      accessibilityLabel="Note"
                      editable={!busy}
                      value={draft.description}
                      onChangeText={(description) => update({ description })}
                      style={[body, { flex: 1, minHeight: size.touchTarget }]}
                    />
                  </Field>
                </>
              ) : null}
            </>
          ) : null}
          <Text
            style={[
              textStyle("bodySmall"),
              { color: pocket.pencil, marginVertical: space[4] },
            ]}
          >
            {transactionDetail(tx, rows).footer}
          </Text>
          {children}
          {!dirty && error ? (
            <Text accessibilityLiveRegion="polite" style={body}>
              {error}
            </Text>
          ) : null}
        </ScreenScrollView>
        {dirty ? (
          <BottomBar tray>
            {error || save.error ? (
              <Text accessibilityLiveRegion="polite" style={body}>
                {error ?? save.error}
              </Text>
            ) : null}
            {forecast !== undefined && forecast !== preview?.previous ? (
              <View accessibilityLiveRegion="polite" style={styles.between}>
                <Text style={body}>
                  {forecast < 0 ? "Il manquerait" : "Reste à dépenser"}
                </Text>
                <MoneyInText
                  style={[
                    textStyle("titleLarge"),
                    {
                      fontFamily: amountFamily("real", true),
                      color: pocket.ink,
                    },
                  ]}
                >
                  {formatMoney(Math.abs(forecast), full)}
                </MoneyInText>
              </View>
            ) : null}
            <View
              style={[
                styles.between,
                wide ? { flexDirection: "column" } : null,
              ]}
            >
              <Button
                variant="primary"
                label="Enregistrer"
                style={wide ? undefined : { flex: 1 }}
                disabled={!save.body}
                loading={busy}
                onPress={() => {
                  if (save.body) commit({ kind: "edit", body: save.body });
                }}
              />
              <Button
                variant="text"
                label="Annuler"
                disabled={busy}
                onPress={() => {
                  setDraft(start);
                  setError(null);
                  Keyboard.dismiss();
                }}
              />
            </View>
          </BottomBar>
        ) : null}
      </Screen>
      <OverflowMenu
        open={menu}
        onClose={() => showMenu(false)}
        groups={[menuItems, [removeItem]]}
        anchor={[BAR_MENU_ANCHOR, { top: insets.top + size.topAppBarSmall }]}
      />
      {discard ? (
        <DiscardDialog
          onKeep={() => ask(null)}
          onDiscard={() => {
            ask(null);
            setDraft(start);
            discard();
          }}
        />
      ) : null}
      {sheet === "date" ? (
        <DateSheet
          value={draft.date}
          today={today}
          yesterday={addDays(today, -1)}
          onPick={(date) => update(pickDate(draft, date, today, ctx).draft)}
          onClose={close}
        />
      ) : null}
      {sheet === "emoji" ? (
        <EmojiSheet
          selected={draft.emoji}
          onPick={(emoji) => update({ emoji })}
          onClose={close}
        />
      ) : null}
      {sheet === "tags" ? (
        <InfoSheet
          title="Étiquettes"
          onClose={close}
          cross
          footer={(dismiss) => (
            <Button
              variant="primary"
              label="Terminé"
              onPress={() => {
                update({ tags: withTypedTag(draft.tags, tag) });
                typeTag("");
                dismiss();
              }}
            />
          )}
        >
          {() => (
            <View style={{ paddingHorizontal: space[4], gap: space[2] }}>
              <TextField
                label="Nouvelle étiquette"
                value={tag}
                onChangeText={typeTag}
                onSubmit={() => {
                  update({ tags: withTypedTag(draft.tags, tag) });
                  typeTag("");
                }}
              />
              {[
                ...new Set([...draft.tags, ...data.tags.map((t) => t.name)]),
              ].map((t) => (
                <Button
                  key={t}
                  variant={draft.tags.includes(t) ? "tonal" : "text"}
                  label={t}
                  icon={draft.tags.includes(t) ? "check" : "sell"}
                  onPress={() =>
                    update({
                      tags: draft.tags.includes(t)
                        ? draft.tags.filter((v) => v !== t)
                        : [...draft.tags, t],
                    })
                  }
                />
              ))}
            </View>
          )}
        </InfoSheet>
      ) : null}
      {sheet === "split" ? (
        <Split tx={tx} ctx={rows} busy={busy} close={close} commit={commit} />
      ) : null}
    </View>
  );
}

function Field({
  title,
  value,
  onPress,
  children,
}: {
  title: string;
  value?: string;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const { pocket } = useTheme();
  const large = stacksAt(useWindowDimensions().fontScale);
  const style = [
    styles.field,
    { borderColor: pocket.divider },
    large
      ? {
          flexDirection: "column" as const,
          alignItems: "stretch" as const,
          paddingTop: space[2],
        }
      : null,
  ];
  const content = (
    <>
      <Text
        style={[
          textStyle("bodyLarge"),
          { color: pocket.pencil, width: large ? "100%" : "33%" },
        ]}
      >
        {title}
      </Text>
      {children ?? (
        <Text
          style={[
            textStyle("titleMedium"),
            { color: pocket.ink, flex: large ? undefined : 1 },
          ]}
        >
          {value}
        </Text>
      )}
      {onPress && !large ? (
        <Icon name="expand_more" size={size.iconInline} color={pocket.pencil} />
      ) : null}
    </>
  );
  return onPress ? (
    <RingPressable
      ring={{ radius: 6 }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${value}`}
      onPress={() => {
        Keyboard.dismiss();
        onPress();
      }}
      style={style}
    >
      {content}
    </RingPressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

function Pick({
  title,
  value,
  options,
  disabled,
  onPick,
}: {
  title: string;
  value: string;
  options: { id: string; name: string; disabled?: boolean }[];
  disabled?: boolean;
  onPick: (id: string) => void;
}) {
  const [open, show] = useState(false);
  return (
    <>
      <Field
        title={title}
        value={value}
        onPress={disabled ? undefined : () => show(true)}
      />
      {open ? (
        <InfoSheet title={title} cross onClose={() => show(false)}>
          {(close) => (
            <View style={{ paddingHorizontal: space[4] }}>
              {options.map((o) => (
                <Button
                  key={o.id}
                  label={o.name}
                  variant={o.name === value ? "tonal" : "text"}
                  disabled={o.disabled}
                  onPress={() => {
                    onPick(o.id);
                    close();
                  }}
                />
              ))}
            </View>
          )}
        </InfoSheet>
      ) : null}
    </>
  );
}

function Split({
  tx,
  ctx,
  busy,
  commit,
  close,
}: {
  tx: Transaction;
  ctx: RowContext;
  busy: boolean;
  commit: (action: Action) => void;
  close: () => void;
}) {
  const key = useKeypadAmount(null);
  const amount = key.cents ?? 0;
  const valid = amount > 0 && amount < tx.amount;
  const name = (tx.lineId && ctx.lines.get(tx.lineId)?.name) || "Hors plan";
  return (
    <FormSheet
      title="Séparer une partie"
      dirty={amount > 0 && !busy}
      cross
      onClose={close}
      keypad={(bottomInset) => (
        <SheetKeypad bottomInset={bottomInset} onKey={key.press} />
      )}
      action={() => null}
    >
      <AmountEntry
        label="Montant en euros"
        text={key.text}
        ink
        errorText={key.helper}
        supportingText={
          valid
            ? `${formatMoney(tx.amount - amount)} restent dans ${name}`
            : `${amount >= tx.amount ? "Moins de" : "Sur"} ${formatMoney(tx.amount)}`
        }
      />
      <LineChoices
        ctx={ctx}
        lines={[...ctx.lines.values()]}
        except={tx.lineId}
        disabled={busy || !valid}
        onPick={(lineId) => {
          if (valid) commit({ kind: "split", amount, lineId });
        }}
      />
    </FormSheet>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space[4], paddingBottom: space[10] },
  amount: {
    flexDirection: "row",
    alignItems: "baseline",
    marginBottom: space[2] + space.half,
  },
  figure: {
    flexShrink: 1,
    fontFamily: amountFamily("real", true),
    padding: 0,
    minWidth: 32,
    minHeight: 64,
  },
  field: {
    minHeight: 50,
    flexDirection: "row",
    gap: space[1],
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: space.half,
  },
  between: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
  },
  note: { marginBottom: space[3] },
});
