// Step 3, _Ton plan_ (onboarding design § Setup): the usual lines as buttons
// whose short sheet asks for an amount (`UsualSheet`), what is planned as
// flat bars on one scale (`LineBar`), and the margin of a full month pinned
// over the button. A line the short sheet can't say whole opens Plan's
// editor, and so does _Autre ligne_ (with _Enregistrer et ajouter_ to chain
// lines). _Supprimer_ is in both sheets, with _Annuler_; asked first when the
// line already has operations. The starter groups come with the first line,
// before the editor opens, or at _Continuer_.
import {
  type Cents,
  editorSummary,
  type Group,
  type Id,
  type Line,
  newId,
  newStarterIds,
  planBoard,
  SETUP_FLOW_COPY,
  starterGroupCommands,
  startingKind,
  type UsualLine,
  usualLeft,
  usualOf,
} from "@pocket/shared";
import { lock, space } from "@pocket/tokens";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { useLocalStore } from "@/data/local-store";
import { amountTextStyle, objectTextStyle, textStyle } from "../../fonts";
import { focusAfterSheet, focusOn } from "../../objects/focus";
import { usePlanInput } from "../../plan/board-data";
import { PLAN_COPY } from "../../plan/copy";
import { createOrPatch } from "../../plan/create-or-patch";
import { invalidAnnouncement, invalidFields } from "../../plan/form-errors";
import { LineFields } from "../../plan/LineFields";
import {
  emptyLineForm,
  formChanged,
  LINE_FIELD_ORDER,
  type LineErrors,
  type LineForm,
  lineBody,
  lineFormFromLine,
  validateLineForm,
} from "../../plan/line-form";
import { runOn } from "../../plan/local-api";
import { countLineOperations } from "../../plan/plan-actions";
import { deleteLineBody, deleteLineTitle } from "../../plan/plan-copy";
import { planView } from "../../plan/plan-data";
import { localApi as api } from "../../plan/pocket-store";
import { writeErrorMessage } from "../../plan/useOnline";
import { widenSeparators } from "../../pocket/MoneyText";
import { createSettler, SETTLE_MS } from "../../pocket/result-strip";
import { Button } from "../../system/Button";
import { ConfirmDialog } from "../../system/ConfirmDialog";
import { useValueFade } from "../../system/CrossFade";
import { FormError } from "../../system/FormError";
import { FormSheet, SheetButton } from "../../system/FormSheet";
import { haptic } from "../../system/haptics";
import { Reveal } from "../../system/Reveal";
import { RowMotion } from "../../system/RowMotion";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { marginFigure, planRows } from "../plan-rows";
import { RemoveButton, useRemoval } from "../removal";
import { removeLine, runAll } from "../writes";
import { LineBar } from "./LineBar";
import { Pick, Picks } from "./Pick";
import { UsualSheet } from "./UsualSheet";

type Editing =
  | { kind: "new"; group: Group; round: number }
  | { kind: "line"; line: Line };
type Short = { usual: UsualLine; line: Line | null };

const OTHER = "other";

export function LinesStep() {
  const { data, ctx, current, rules, today } = useSetup();
  const { busy, advance, attempt, errorBox } = useSetupNav();
  const store = useLocalStore();
  // One set for the step: whichever save makes the groups, or finishes them.
  const [groupIds] = useState(() => newStarterIds(newId));
  const [short, setShort] = useState<Short | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  /** The usual line being added: its bar waits, empty, for its sheet to leave. */
  const [adding, setAdding] = useState<Id | null>(null);
  /** The last one added: its fill draws, and TalkBack goes to it. */
  const [landed, setLanded] = useState<Id | null>(null);
  const saved = useRef<Id | null>(null);
  const [asked, setAsked] = useState<{ line: Line; count: number } | null>(
    null,
  );
  const bars = useRef(new Map<Id, HostInstance>());
  const picks = useRef(new Map<string, HostInstance>());
  /** Calls off TalkBack's move to the last bar added. */
  const toBar = useRef<(() => void) | null>(null);
  // Another sheet opened before it, or the step left: it stays there.
  const opened = short !== null || editing !== null || asked !== null;
  useEffect(() => {
    if (opened) toBar.current?.();
  }, [opened]);
  useEffect(() => () => toBar.current?.(), []);
  const removal = useRemoval();

  const setupStore = store && {
    run: (command: Parameters<typeof runOn>[1]) => runOn(store, command),
    state: () => store.state,
  };

  const remove = (line: Line, asked = false) =>
    void removal(
      PLAN_COPY.lineDeleted,
      async () => {
        const undo = await removeLine(api, line, data.overrides);
        focusOn(() => picks.current.get(usualOf(line)?.key ?? OTHER));
        return undo;
      },
      asked,
    );
  const askRemove = (line: Line) => {
    const count = countLineOperations(data.transactions, line.id);
    if (count > 0) setAsked({ line, count });
    else remove(line);
  };

  const view = useMemo(
    () => planView(current, ctx, { reveal: true }),
    [current, ctx],
  );
  const input = usePlanInput(rules, today, current);
  const rows = useMemo(
    () => (input ? planRows(view, planBoard(input, today), current, ctx) : []),
    [view, input, today, current, ctx],
  );

  const starters = async () => {
    if (!setupStore) return;
    await runAll(
      setupStore.run,
      starterGroupCommands(setupStore.state(), groupIds),
    );
  };
  const other = () =>
    void attempt(async () => {
      await starters();
      const [group] = (store?.state.all("group") ?? [])
        .filter((g) => g.archivedAt === null)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      if (group) setEditing({ kind: "new", group, round: 0 });
    });

  const closeShort = () => {
    setShort(null);
    setAdding(null);
    const id = saved.current;
    saved.current = null;
    if (id === null) return;
    setLanded(id);
    // The button that opened the sheet has gone: the new bar takes its place.
    toBar.current = focusAfterSheet(() => bars.current.get(id));
  };

  return (
    <StepLayout
      errorBox={errorBox}
      before={
        <MarginStrip margin={view.summary.margin} hasLines={rows.length > 0} />
      }
      bottom={
        <StepButtons busy={busy} onContinue={() => void advance(starters)} />
      }
    >
      <View>
        <RowMotion scope="lines">
          {rows.map((row) => (
            <LineBar
              key={row.line.id}
              ref={(bar) => {
                if (bar) bars.current.set(row.line.id, bar);
                else bars.current.delete(row.line.id);
              }}
              row={row}
              empty={row.line.id === adding}
              own={row.line.id === landed ? true : undefined}
              onPress={() => {
                if (busy) return;
                const usual = usualOf(row.line);
                if (usual) setShort({ usual, line: row.line });
                else setEditing({ kind: "line", line: row.line });
              }}
            />
          ))}
        </RowMotion>
        <Picks>
          {usualLeft(data.lines).map((usual) => (
            <Pick
              key={usual.key}
              ref={(view) => {
                if (view) picks.current.set(usual.key, view);
                else picks.current.delete(usual.key);
              }}
              icon={usual.icon}
              label={usual.name}
              onPress={() => {
                if (!busy) setShort({ usual, line: null });
              }}
            />
          ))}
          <Pick
            key={OTHER}
            ref={(view) => {
              if (view) picks.current.set(OTHER, view);
              else picks.current.delete(OTHER);
            }}
            icon="add"
            label={SETUP_FLOW_COPY.otherLine}
            onPress={() => {
              if (!busy) other();
            }}
          />
        </Picks>
      </View>
      {short && setupStore ? (
        <UsualSheet
          key={short.usual.key}
          {...short}
          store={setupStore}
          pots={data.pots}
          accountId={data.settings.defaultAccountId}
          groupIds={groupIds}
          month={current}
          today={today}
          onSaving={setAdding}
          onSaved={(id) => {
            saved.current = id;
          }}
          onClose={closeShort}
          onRemove={askRemove}
        />
      ) : null}
      {editing ? (
        <QuickLineSheet
          key={
            editing.kind === "new"
              ? `new-${editing.group.id}-${editing.round}`
              : `${editing.line.id}-${editing.line.updatedAt}`
          }
          editing={editing}
          onClose={() => setEditing(null)}
          onAgain={() =>
            editing.kind === "new"
              ? setEditing({ ...editing, round: editing.round + 1 })
              : setEditing(null)
          }
          onRemove={askRemove}
        />
      ) : null}
      {/* Once the sheet is gone: never a dialog over a sheet. */}
      {asked && !editing && !short ? (
        <ConfirmDialog
          title={deleteLineTitle(asked.line.name)}
          body={deleteLineBody(asked.count)}
          confirm={PLAN_COPY.remove}
          destructive
          cancel={PLAN_COPY.cancel}
          onClose={() => setAsked(null)}
          onConfirm={() => {
            setAsked(null);
            remove(asked.line, true);
          }}
        />
      ) : null}
    </StepLayout>
  );
}

/**
 * The margin of a full month, pinned: said once the lines are done changing,
 * as a sheet's save may write several records.
 */
function MarginStrip({
  margin,
  hasLines,
}: {
  margin: Cents;
  hasLines: boolean;
}) {
  const { colors, pocket } = useTheme();
  const { text, spoken } = marginFigure(margin, hasLines);
  const fade = useValueFade(text);
  const [said, setSaid] = useState(spoken);
  const [settler] = useState(() => createSettler<string>(SETTLE_MS, setSaid));
  useEffect(() => {
    settler.push(spoken);
    return settler.cancel;
  }, [settler, spoken]);
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={said || SETUP_FLOW_COPY.margin}
      style={styles.strip}
    >
      <Text style={[styles.label, { color: colors.onSurface }]}>
        {SETUP_FLOW_COPY.margin}
      </Text>
      <Animated.View style={fade}>
        <Text style={[FIGURE, { color: pocket.pencil }]}>
          {widenSeparators(text, FIGURE)}
        </Text>
      </Animated.View>
    </View>
  );
}

/**
 * Plan's line form (plan.md § Line editor), in a sheet during setup: _Autre
 * ligne_, and a line the short sheet can't say whole.
 */
function QuickLineSheet({
  editing,
  onClose,
  onAgain,
  onRemove,
}: {
  editing: Editing;
  onClose: () => void;
  /** After _Enregistrer et ajouter_: a fresh form in the same group. */
  onAgain: () => void;
  onRemove: (line: Line) => void;
}) {
  const { colors } = useTheme();
  const { data, current, rules } = useSetup();
  const line = editing.kind === "line" ? editing.line : null;
  const [start] = useState<LineForm>(() =>
    editing.kind === "line"
      ? lineFormFromLine(editing.line)
      : emptyLineForm({
          groupId: editing.group.id,
          ...startingKind(editing.group),
          startMonth: current,
          defaultAccountId: data.settings.defaultAccountId,
        }),
  );
  const [form, setForm] = useState(start);
  const [errors, setErrors] = useState<LineErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState<"save" | "again" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [lineId] = useState(() => line?.id ?? newId());
  const last = useRef<() => void>(() => {});

  const update = (patch: Partial<LineForm>) => {
    if (saving) return;
    const next = { ...form, ...patch };
    setForm(next);
    if (submitted) {
      const result = validateLineForm(next);
      setErrors(result.ok ? {} : result.errors);
    }
  };

  const summary =
    form.amount !== null
      ? editorSummary(
          {
            ...lineBody(form),
            amount: form.amount,
            dueDay: Number.parseInt(form.dueDay, 10) || null,
          } as unknown as Parameters<typeof editorSummary>[0],
          { month: current, current, rules, accounts: data.accounts },
        )
      : null;
  const summaryFade = useValueFade(summary ?? undefined);

  const save = async (again: boolean, close: () => void) => {
    if (saving) return;
    last.current = () => void save(again, close);
    setFormError(null);
    const result = validateLineForm(form);
    setSubmitted(true);
    if (!result.ok) {
      haptic("reject");
      setErrors(result.errors);
      const wrong = invalidFields(LINE_FIELD_ORDER.new, result.errors);
      if (wrong.includes("endMonth")) setMoreOpen(true);
      const said = invalidAnnouncement(wrong.length);
      if (said) AccessibilityInfo.announceForAccessibility(said);
      return;
    }
    setErrors({});
    setSaving(again ? "again" : "save");
    try {
      const body = result.body;
      if (line) {
        await api.linesPatch({ params: { id: line.id }, body });
      } else {
        await createOrPatch({
          id: lineId,
          list: async () => (await api.linesList()).lines,
          create: () => api.linesCreate({ body: { ...body, id: lineId } }),
          patch: () => api.linesPatch({ params: { id: lineId }, body }),
        });
      }
      haptic("confirm");
      if (again) onAgain();
      else close();
    } catch (error) {
      haptic("reject");
      setFormError(writeErrorMessage(error));
    } finally {
      setSaving(null);
    }
  };

  return (
    <FormSheet
      title={line ? line.name : C.newLine}
      dirty={formChanged(start, form) && saving === null}
      onClose={onClose}
      action={(close) => (
        <View style={styles.actions}>
          {line ? (
            <RemoveButton
              disabled={saving !== null}
              onPress={() => {
                close();
                onRemove(line);
                return true;
              }}
            />
          ) : (
            <Button
              variant="tonal"
              label={C.saveAndAdd}
              fullWidth
              loading={saving === "again"}
              disabled={saving === "save"}
              onPress={() => void save(true, close)}
            />
          )}
          <SheetButton
            label={C.save}
            loading={saving === "save"}
            disabled={saving === "again"}
            onPress={() => void save(false, close)}
          />
        </View>
      )}
    >
      <Reveal open={Boolean(summary)} gap={space[4]}>
        <Animated.View style={summaryFade}>
          <Text
            accessibilityLiveRegion="polite"
            style={[textStyle("bodyLarge"), { color: colors.onSurfaceVariant }]}
          >
            {summary}
          </Text>
        </Animated.View>
      </Reveal>
      <FormError
        gap={space[4]}
        message={formError}
        icon="error"
        onRetry={() => last.current()}
      />
      <LineFields
        order="new"
        isNew={!line}
        form={form}
        update={update}
        errors={errors}
        readOnly={saving !== null}
        groups={data.groups.filter((g) => g.archivedAt === null)}
        accounts={data.accounts}
        pots={data.pots}
        current={current}
        moreOpen={moreOpen}
        onMoreOpen={setMoreOpen}
        focusFirst={line ? undefined : "name"}
      />
    </FormSheet>
  );
}

const FIGURE = amountTextStyle("title", "planned");

const styles = StyleSheet.create({
  // The lock's strip is 20 in and 10 under its rule. Text too large for one
  // line puts the figure under its words.
  strip: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: space[3],
    marginTop: -space.half,
    marginHorizontal: space[1],
  },
  label: {
    ...objectTextStyle("labelLoose"),
    lineHeight: lock.lineHeight.figureUnder,
    flexShrink: 1,
  },
  actions: { gap: space[2] },
});
