import {
  ApiError,
  activityEditPreview,
  addDays,
  addPath,
  budgetMonthOf,
  type CommandOf,
  capitalize,
  countsForMonths,
  createLineLabel,
  type EditorAction,
  ERROR_MESSAGES,
  EXPENSE_NAME_MAX,
  editorActions,
  formatMoney,
  type Id,
  isUndated,
  type LikelyLine,
  type LocalState,
  monthWords,
  nameSuggestions,
  newLineOffer,
  newLineStart,
  type Transaction,
  tagSuggestions,
  UNDATED_COPY,
} from "@pocket/shared";
import { motion, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { type ReactNode, useCallback, useMemo, useRef, useState } from "react";
import {
  Keyboard,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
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
  endValue,
  likelyMode,
  pickerSections,
  readEndValue,
  transferEnds,
  withTypedTag,
} from "../add/lines";
import { potChoices, potLocked } from "../add/pot-payment";
import { DateSheet, LinePickerSheet } from "../add/sheets";
import { useNewLine } from "../add/useNewLine";
import { stacksAt } from "../font-scale";
import { amountFamily, fieldValueStyle, textStyle } from "../fonts";
import { useTodayBundle } from "../home/store-data";
import { writes } from "../home/writes";
import { AmountEntry } from "../objects/AmountEntry";
import { SheetKeypad } from "../objects/SheetKeypad";
import { Unfold } from "../objects/Unfold";
import { useSheetAmount } from "../objects/useSheetAmount";
import { MoreOptions } from "../plan/PlanEditorParts";
import { rulesOrDefault } from "../plan/plan-data";
import { MoneyInText } from "../pocket/MoneyInText";
import { settle } from "../settle";
import { sharedMonth } from "../shared-month";
import { Arrival, Arrive } from "../system/Arrive";
import { BottomBar } from "../system/BottomBar";
import { Button } from "../system/Button";
import { Chip } from "../system/Chip";
import { DiscardDialog } from "../system/ConfirmDialog";
import { useValueFade } from "../system/CrossFade";
import { EntryAmountField } from "../system/EntryAmountField";
import { FieldRow } from "../system/FieldRow";
import { FormSheet } from "../system/FormSheet";
import { useFieldChain } from "../system/field-chain";
import { haptic } from "../system/haptics";
import { IconButton } from "../system/IconButton";
import { InfoSheet } from "../system/InfoSheet";
import { InlineTextField } from "../system/InlineTextField";
import {
  BAR_MENU_ANCHOR,
  type MenuItem,
  OverflowMenu,
} from "../system/OverflowMenu";
import { Reveal } from "../system/Reveal";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import type { SelectOption } from "../system/SelectField";
import { SelectMenu } from "../system/SelectMenu";
import { useSnackbar } from "../system/snackbar";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { LineChoices, lineItems } from "./ActivityChoices";
import { useSearchBack } from "./back";
import {
  ACTIVITY_COPY as C,
  closedMonthNote,
  filedIn,
  lineLead,
  repeatedToday,
  splitDone,
  splitOf,
  staysIn,
} from "./copy";
import { activityRow, type RowContext, rowContext } from "./days";
import { transactionDetail } from "./detail";
import { editorBody, editorStart, openingEntry } from "./edit-model";
import { activityReturn, closeActivitySearch } from "./session";

const full = { centsMode: "always" } as const;
const E = C.editor;
type TypeChoice = "expense" | "refund" | "income";
const TYPES: SelectOption<TypeChoice>[] = [
  { value: "expense", label: C.types.expense },
  { value: "refund", label: C.types.refund },
  { value: "income", label: C.types.income },
];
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
  const ctx = useMemo(
    () => ({
      ...data,
      rules: rulesOrDefault(data.rules, today),
      defaultAccountId: data.settings.defaultAccountId,
      edit: { today, stored: tx.countsFor },
    }),
    [data, today, tx.countsFor],
  );
  const rows = useMemo(() => rowContext(ctx, today), [ctx, today]);
  const [start] = useState(() => editorStart(tx, ctx));
  const [draft, setDraft] = useState(start);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const [menu, showMenu] = useState(false);
  const [more, setMore] = useState(false);
  const [sheet, open] = useState<
    "date" | "tags" | "emoji" | "split" | "line" | null
  >(null);
  const [lineQuery, setLineQuery] = useState("");
  const [discard, ask] = useState<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Why what was pasted isn't an amount: the one still there isn't saved
  // until it is edited (KD3).
  const [refused, setRefused] = useState<string | null>(null);
  const [tag, typeTag] = useState("");
  // The name as typed here, until a known one is taken (LG-61).
  const [typedName, setTypedName] = useState("");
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
  const save = useMemo<
    ReturnType<typeof editorBody> | { body?: never; error?: never }
  >(
    () => (refused ? {} : editorBody(draft, ctx, tx)),
    [draft, ctx, tx, refused],
  );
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
            ? repeatedToday(title, formatMoney(tx.amount))
            : action.kind === "split"
              ? splitDone(formatMoney(action.amount), dest ?? null)
              : tx.type === "expense" &&
                  tx.lineId !== result.transaction.lineId &&
                  result.transaction.type === "expense"
                ? dest
                  ? filedIn(dest)
                  : E.unplannedExpense
                : E.saved;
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
  const locked = potLocked(tx, data.pendingTransfers);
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
  const does: Record<EditorAction, () => void> = {
    repeat: () => commit({ kind: "repeat" }),
    split: () => open("split"),
    refund: () => router.push(addPath({ refund: tx.id })),
    line: () => open("line"),
  };
  const menuItems: MenuItem[] = editorActions({
    tx,
    line: line ?? null,
    accountOpen: !rows.accounts.get(tx.accountId)?.archivedAt,
    potLocked: locked,
    otherLines: lineItems(data.lines, rows).length > 0,
    lineRow: !offer,
  }).map(({ key, label }) => ({
    label,
    // The line is part of what is being edited; the others leave it.
    onPress: key === "line" ? does.line : () => protect(does[key]),
  }));
  const current = budgetMonthOf(today, ctx.rules);
  const month = effectiveCountsFor(draft, ctx);
  const closed = data.closes.some((c) => c.month === month && !c.reopenedAt);
  const pots = potChoices(
    accountsFrom(data, true).pots,
    data.pendingTransfers,
    tx.id,
  );
  // What the operation is on stays offered, archived since or not.
  const own = [tx.accountId, tx.toAccountId, tx.potId, tx.toPotId];
  const ends = transferEnds(data.accounts, data.pots, own);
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
  const transfer = draft.type === "transfer";
  const field = useFieldChain(["amount", !limited && !transfer && "name"]);
  const forecast = preview?.forecast;
  const remains = next && selected && !closed && !draft.paidFromPotId;
  const pickLine = (id: Id | null) => {
    haptic("segmentTick");
    update({ lineId: id });
  };
  const close = () => {
    open(null);
    typeTag("");
  };
  const mode = likelyMode(draft.type, draft.refund);
  const names = useMemo(
    () =>
      typedName.trim() === ""
        ? []
        : nameSuggestions({
            mode,
            typed: typedName,
            today,
            month: current,
            ctx,
          }),
    [typedName, mode, today, current, ctx],
  );
  const closedMonths = data.closes
    .filter((c) => !c.reopenedAt)
    .map((c) => c.month);
  const newLine = useNewLine<null>(data, current, (_, lineId) =>
    pickLine(lineId),
  );
  const makeLine = (name: string) => {
    if (mode === "transfer") return;
    newLine.show({
      asked: null,
      start: newLineStart({
        mode,
        name,
        date: draft.date,
        // From the operation's month; a closed or a coming one, from now.
        month: month > current || closed ? current : month,
        groups: data.groups,
        lines: data.lines,
      }),
    });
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
          <Arrival>
            <Arrive index={0} style={styles.amount}>
              <EntryAmountField
                label={E.amount}
                text={draft.amount}
                onChangeText={(amount) => {
                  setRefused(null);
                  update({ amount });
                }}
                refused={refused}
                onRefused={(message) => {
                  haptic("reject");
                  setRefused(message);
                }}
                disabled={busy}
                onNext={field("amount").onNext}
              />
            </Arrive>
            <Arrive index={1}>
              <Reveal open={closed}>
                <Text style={sub}>
                  {closedMonthNote(
                    capitalize(monthWords(month, current)),
                    monthWords(current, current),
                  )}
                </Text>
              </Reveal>
              {limited ? <Text style={sub}>{C.beforePocket}</Text> : null}
              <Reveal open={Boolean(remains)}>
                {remains ? (
                  <Edited value={`${selected.id} ${next.remaining}`}>
                    {/* One purchase, made by this one: nothing is left of it. */}
                    {isUndated(selected) && next.remaining === 0 ? (
                      <Text style={[sub, styles.note]}>
                        {lineLead(selected.name)}
                        {UNDATED_COPY.made}
                      </Text>
                    ) : (
                      <Text style={[sub, styles.note]}>
                        {lineLead(selected.name)}
                        {next.remaining < 0 ? "" : E.remains}
                        <MoneyInText
                          style={[
                            textStyle("titleMedium"),
                            { color: pocket.ink },
                          ]}
                        >
                          {formatMoney(Math.abs(next.remaining))}
                        </MoneyInText>
                        {next.remaining < 0 ? E.tooMuch : ""}
                        {E.on}
                        <MoneyInText widenWith={sub}>
                          {formatMoney(next.planned)}
                        </MoneyInText>
                      </Text>
                    )}
                  </Edited>
                ) : null}
              </Reveal>
              {offer ? (
                <View style={styles.offer}>
                  <Reveal open={!selected}>
                    <Text style={[sub, styles.note]}>{E.whichLine}</Text>
                  </Reveal>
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
                <Text style={[sub, styles.note]}>{E.transferNote}</Text>
              ) : null}
              {!limited && !transfer ? (
                <>
                  <FieldRow label={E.name}>
                    <InlineTextField
                      ref={field("name").ref}
                      label={E.name}
                      disabled={busy}
                      placeholder={E.optional}
                      value={draft.name}
                      onChangeText={(name) => {
                        update({ name });
                        setTypedName(name);
                      }}
                      maxLength={EXPENSE_NAME_MAX}
                    />
                  </FieldRow>
                  {/* One shop, one spelling: its line and its memory. */}
                  <Reveal open={names.length > 0 && !busy}>
                    <View style={styles.names}>
                      <RowMotion scope="names" own={false}>
                        {names.map((known) => (
                          <Chip
                            key={known.name}
                            label={known.name}
                            wrap
                            onPress={() => {
                              update({
                                name: known.name,
                                emoji: draft.emoji ?? known.emoji,
                              });
                              setTypedName("");
                            }}
                          />
                        ))}
                      </RowMotion>
                    </View>
                  </Reveal>
                </>
              ) : null}
              {!offer && (!transfer || choices.length || selected) ? (
                <FieldRow
                  label={C.line}
                  value={selected?.name ?? C.unplanned}
                  disabled={busy}
                  onPress={() => open("line")}
                />
              ) : null}
              {!limited ? (
                <>
                  <FieldRow
                    label={E.date}
                    value={dateChoice(draft.date, today).label}
                    onPress={() => open("date")}
                  />
                  {transfer ? (
                    (["from", "to"] as const).map((end) => {
                      const from = end === "from";
                      const account = from
                        ? draft.accountId
                        : draft.toAccountId;
                      const pot = from ? draft.fromPotId : draft.toPotId;
                      return (
                        <ChoiceRow
                          key={end}
                          label={from ? E.from : C.to}
                          value={account ? endValue(account, pot) : null}
                          options={ends}
                          disabled={busy}
                          onChange={(id) =>
                            update(
                              setTransferEnd(
                                {
                                  ...draft,
                                  lineId: from ? draft.lineId : null,
                                },
                                end,
                                readEndValue(id),
                              ),
                            )
                          }
                        />
                      );
                    })
                  ) : (
                    <ChoiceRow
                      label={E.account}
                      value={draft.accountId}
                      options={accountOptions(data.accounts, own).map((a) => ({
                        value: a.id,
                        label: a.name,
                      }))}
                      disabled={busy}
                      onChange={(id) => update({ accountId: id })}
                    />
                  )}
                  <FieldRow
                    label={E.tag}
                    value={draft.tags.join(", ") || E.noTag}
                    onPress={() => open("tags")}
                  />
                  <MoreOptions open={more} onOpen={setMore} />
                  <Unfold open={more}>
                    <ChoiceRow
                      label={E.countsFor}
                      value={month}
                      options={countsForMonths(
                        countsForChoices(draft, ctx),
                        closedMonths,
                        (id) => capitalize(monthWords(id, current)),
                      )}
                      disabled={busy}
                      onChange={(v) => update({ countsFor: v })}
                    />
                    <Reveal
                      open={
                        !transfer &&
                        draft.type === "expense" &&
                        !draft.refund &&
                        Boolean(pots.length || draft.paidFromPotId)
                      }
                    >
                      <ChoiceRow
                        label={E.paidWith}
                        value={draft.paidFromPotId ?? ""}
                        options={[
                          { value: "", label: E.theAccount },
                          ...pots
                            .filter(
                              (p) =>
                                !p.disabled || p.id === draft.paidFromPotId,
                            )
                            .map((p) => ({
                              value: p.id,
                              label: `${p.name}, ${
                                p.supporting ??
                                formatMoney(p.available, {
                                  centsMode: "always",
                                })
                              }`,
                            })),
                        ]}
                        shown={
                          pots.find((p) => p.id === draft.paidFromPotId)?.name
                        }
                        disabled={busy || locked}
                        onChange={(id) =>
                          update({ paidFromPotId: id ? (id as Id) : null })
                        }
                      />
                    </Reveal>
                    {!transfer ? (
                      <>
                        <ChoiceRow
                          label={E.type}
                          value={
                            draft.type === "income"
                              ? "income"
                              : draft.refund
                                ? "refund"
                                : "expense"
                          }
                          options={TYPES}
                          disabled={busy || locked}
                          onChange={(t) =>
                            update(
                              setRefund(
                                setType(
                                  draft,
                                  t === "income" ? "income" : "expense",
                                  ctx,
                                ),
                                t === "refund",
                                ctx,
                              ),
                            )
                          }
                        />
                        <FieldRow
                          label={E.emoji}
                          value={draft.emoji ?? E.noEmoji}
                          onPress={() => open("emoji")}
                        />
                      </>
                    ) : null}
                    <FieldRow label={E.note}>
                      <InlineTextField
                        multiline
                        label={E.note}
                        disabled={busy}
                        value={draft.description}
                        onChangeText={(description) => update({ description })}
                      />
                    </FieldRow>
                  </Unfold>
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
              <Reveal open={!dirty && error !== null}>
                <Text accessibilityLiveRegion="polite" style={body}>
                  {error}
                </Text>
              </Reveal>
            </Arrive>
          </Arrival>
        </ScreenScrollView>
        {dirty ? (
          <BottomBar tray>
            <Reveal open={Boolean(error || save.error)} gap={space[2]}>
              <Text accessibilityLiveRegion="polite" style={body}>
                {error ?? save.error}
              </Text>
            </Reveal>
            <Reveal
              open={forecast !== undefined && forecast !== preview?.previous}
              gap={space[2]}
            >
              {forecast === undefined ? null : (
                <Edited value={forecast}>
                  <View accessibilityLiveRegion="polite" style={styles.between}>
                    <Text style={body}>
                      {forecast < 0 ? E.wouldMiss : E.leftToSpend}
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
                </Edited>
              )}
            </Reveal>
            <View
              style={[
                styles.between,
                wide ? { flexDirection: "column" } : null,
              ]}
            >
              <Button
                variant="primary"
                label={E.save}
                style={wide ? undefined : { flex: 1 }}
                disabled={!save.body}
                loading={busy}
                onPress={() => {
                  if (save.body) commit({ kind: "edit", body: save.body });
                }}
              />
              <Button
                variant="text"
                flush={wide ? undefined : "end"}
                label={E.cancel}
                disabled={busy}
                onPress={() => {
                  setDraft(start);
                  setRefused(null);
                  setTypedName("");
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
          title={C.tags}
          onClose={close}
          cross
          footer={(dismiss) => (
            <Button
              variant="primary"
              label={E.done}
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
                label={E.newTag}
                value={tag}
                onChangeText={typeTag}
                onSubmit={() => {
                  update({ tags: withTypedTag(draft.tags, tag) });
                  typeTag("");
                }}
              />
              {/* The ones it has, then those that hold what is typed (LG-23). */}
              {[
                ...draft.tags,
                ...tagSuggestions(
                  data.tags.map((t) => t.name),
                  draft.tags,
                  tag,
                  data.tags.length,
                ),
              ].map((t) => (
                <Button
                  key={t}
                  variant={draft.tags.includes(t) ? "tonal" : "text"}
                  label={t}
                  icon={draft.tags.includes(t) ? "check" : "sell"}
                  onPress={() => {
                    const has = draft.tags.includes(t);
                    update({
                      tags: has
                        ? draft.tags.filter((v) => v !== t)
                        : [...draft.tags, t],
                    });
                    // Taken in place of what was typed to find it.
                    if (!has) typeTag("");
                  }}
                />
              ))}
            </View>
          )}
        </InfoSheet>
      ) : null}
      {sheet === "line" ? (
        <LinePickerSheet
          sections={pickerSections({
            type: draft.type,
            refund: draft.refund,
            month,
            today,
            toPotId: draft.toPotId,
            ctx,
            query: lineQuery,
          })}
          query={lineQuery}
          onQuery={setLineQuery}
          selectedId={draft.lineId}
          create={
            newLineOffer({
              mode,
              query: lineQuery,
              lines: data.lines,
              groups: data.groups,
            })
              ? {
                  label: createLineLabel(lineQuery),
                  onPress: () => makeLine(lineQuery),
                }
              : null
          }
          onPick={(chip: LikelyLine | null) => pickLine(chip?.line.id ?? null)}
          onClose={() => {
            open(null);
            setLineQuery("");
          }}
        />
      ) : null}
      {newLine.sheet}
      {sheet === "split" ? (
        <Split tx={tx} ctx={rows} busy={busy} close={close} commit={commit} />
      ) : null}
    </View>
  );
}

/** Words that follow the amount as it is typed: they dip and come back. */
function Edited({
  value,
  children,
}: {
  value: string | number;
  children: ReactNode;
}) {
  return <Animated.View style={useValueFade(value)}>{children}</Animated.View>;
}

/**
 * A row whose choice is the system select's menu (Compte, Compte pour,
 * Payée avec, Type; the lock's `.pick` select): chosen by value, the
 * chosen item checked and said selected. Disabled: the row is plain.
 */
function ChoiceRow<V extends string>({
  label,
  value,
  options,
  shown,
  disabled,
  onChange,
}: {
  label: string;
  value: V | null;
  options: readonly SelectOption<V>[];
  /** What the row says of its choice, when the menu says more. */
  shown?: string;
  disabled?: boolean;
  onChange: (value: V) => void;
}) {
  const { pocket } = useTheme();
  const [open, show] = useState(false);
  const chosen = shown ?? options.find((o) => o.value === value)?.label;
  return (
    <FieldRow
      label={label}
      value={chosen}
      accessibilityLabel={[label, chosen].filter(Boolean).join(", ")}
      onPress={disabled ? undefined : () => show(true)}
    >
      {/* The menu inside the row, as the select field has it: anchored
          to the value, the row still taking the touch. */}
      <View style={styles.choice}>
        <Text style={[fieldValueStyle(), { color: pocket.ink }]}>
          {chosen ?? ""}
        </Text>
        <SelectMenu
          open={open && !disabled}
          value={value}
          options={options}
          onChange={onChange}
          onClose={() => show(false)}
        />
      </View>
    </FieldRow>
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
  const key = useSheetAmount(null);
  const amount = key.cents ?? 0;
  const valid = amount > 0 && amount < tx.amount;
  const name = (tx.lineId && ctx.lines.get(tx.lineId)?.name) || C.unplanned;
  return (
    <FormSheet
      title={E.split}
      dirty={(amount > 0 || key.refused !== null) && !busy}
      cross
      onClose={close}
      keypad={(bottomInset) => (
        <SheetKeypad bottomInset={bottomInset} onKey={key.press} />
      )}
      action={() => null}
    >
      <AmountEntry
        label={E.amount}
        {...key.entry}
        ink
        errorText={key.helper}
        supportingText={
          valid
            ? staysIn(formatMoney(tx.amount - amount), name)
            : splitOf(formatMoney(tx.amount), amount >= tx.amount)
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
  amount: { marginBottom: space[2] + space.half },
  offer: { marginBottom: space[4] },
  between: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[2],
  },
  note: { marginBottom: space[3] },
  names: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: space[2],
    paddingBottom: space[3],
  },
  choice: { flex: 1, alignSelf: "stretch", justifyContent: "center" },
});
