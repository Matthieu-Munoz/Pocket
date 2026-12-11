// Activity's filter chips (activity.md § Search and filters): _Période_,
// _Ligne_, _Étiquette_, _Compte_, _Type_ in one row that scrolls sideways.
// A set chip is selected, shows its value (_Ligne : Courses_) and ends with
// `close`, which clears it; tapping its body reopens its picker, a bottom
// sheet. _Effacer les filtres_ ends the row once two or more are set.
// _Période_ applies and closes when chosen; the multi-select sheets apply
// with _Appliquer_ at their bottom (patterns § Pickers; `filter-sheet.ts`).
// The month view's row leaves _Période_ out (`withPeriod={false}`): the
// header's month strip sets the period there (bars spec B9, as amended).
// It comes first again in search and while a filter is set, where the
// results cover every month.
import {
  ModalBottomSheet,
  type ModalBottomSheetRef,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import type { Id } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { textStyle } from "../fonts";
import { Button } from "../system/Button";
import { Checkbox } from "../system/Checkbox";
import { Chip } from "../system/Chip";
import { PocketHost } from "../system/PocketHost";
import { RadioGroup } from "../system/RadioGroup";
import { useTheme } from "../theme";
import { ACTIVITY_COPY as C } from "./copy";
import {
  type ChipKey,
  chipsShown,
  cleared,
  hasApply,
  isSet,
  openSheet,
  type SheetEvent,
  type SheetState,
  sheetStep,
  type TickList,
} from "./filter-sheet";
import {
  type ActivityFilters,
  AFTER_CLOSE_CHIP,
  chipLabels,
  type LineChoice,
  NO_FILTERS,
  PERIOD_LABELS,
  PERIODS,
  type Period,
  type SearchContext,
  setFilterCount,
  TYPE_FILTERS,
  type TypeFilter,
  UNPLANNED,
} from "./filters";

/** The _Appliquer_ row under a multi-select list: the button and its padding. */
const APPLY_ROW = size.touchTarget + space[2] + space[4];

const NAMES: Record<ChipKey, string> = {
  period: C.periodChip,
  lines: C.lineChip,
  tags: C.tagChip,
  accounts: C.accountChip,
  types: C.typeChip,
};

export function FilterChips({
  filters,
  ctx,
  onChange,
  withPeriod = true,
}: {
  filters: ActivityFilters;
  ctx: SearchContext;
  onChange: (f: ActivityFilters) => void;
  /** _Période_ first in the row (search); false under the month strip. */
  withPeriod?: boolean;
}) {
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const labels = chipLabels(filters, ctx);
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // A ScrollView grows by default: in the search view's column it took
        // half the space a short result list left, pushing the results down.
        style={styles.strip}
        contentContainerStyle={styles.row}
      >
        {/* _Ajoutée après clôture_: set from a closed month, no picker. */}
        {filters.afterClose ? (
          <Chip
            label={AFTER_CLOSE_CHIP}
            selected
            onRemove={() => onChange({ ...filters, afterClose: null })}
            testID="chip-after-close"
          />
        ) : null}
        {chipsShown(withPeriod).map((key) => {
          const set = isSet(filters, key);
          return (
            <Chip
              key={key}
              label={labels[key]}
              selected={set}
              onPress={() => setSheet(openSheet(filters, key))}
              onRemove={set ? () => onChange(cleared(filters, key)) : undefined}
            />
          );
        })}
        {setFilterCount(filters) >= 2 ? (
          <Button
            variant="text"
            label={C.clearFilters}
            onPress={() => onChange({ ...NO_FILTERS, query: filters.query })}
          />
        ) : null}
      </ScrollView>
      {sheet ? (
        <FilterSheet
          sheet={sheet}
          filters={filters}
          ctx={ctx}
          onDraft={(draft) => setSheet({ ...sheet, draft })}
          onDone={(apply) => {
            setSheet(null);
            if (apply) onChange(apply);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * One chip's picker in a modal bottom sheet titled with the chip's name. A
 * choice that closes it slides the sheet away first, then applies: in the
 * month view the filters swap the month for the search view, which would
 * otherwise drop the sheet without its exit.
 */
function FilterSheet({
  sheet,
  filters,
  ctx,
  onDraft,
  onDone,
}: {
  sheet: SheetState;
  /** The applied filters. */
  filters: ActivityFilters;
  ctx: SearchContext;
  onDraft: (draft: ActivityFilters) => void;
  /** The sheet is gone; apply these filters (null: no change). */
  onDone: (apply: ActivityFilters | null) => void;
}) {
  const { which, draft } = sheet;
  const ref = useRef<ModalBottomSheetRef>(null);
  const closing = useRef(false);
  const send = (event: SheetEvent) => {
    if (closing.current) return;
    const step = sheetStep(filters, sheet, event);
    if (!step.close) return onDraft(step.draft);
    closing.current = true;
    // Dismissed by the user: the sheet is already on its way out.
    if (event.type === "dismiss") return onDone(null);
    const hidden = ref.current?.hide() ?? Promise.resolve();
    void hidden.catch(() => {}).finally(() => onDone(step.apply));
  };
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Full height minus the status bar, the handle's 48dp and the title's row.
  const maxHeight =
    height - insets.top - size.touchTarget - size.topAppBarSmall;
  return (
    <PocketHost style={styles.host} pointerEvents="none">
      <ModalBottomSheet
        ref={ref}
        onDismissRequest={() => send({ type: "dismiss" })}
        containerColor={colors.surfaceContainerLow}
        // Opens at its full height (the content's, up to the screen), so
        // _Appliquer_ shows without a drag. On the emulator, RN views in an
        // RNHostView stop taking taps once the sheet is dragged from
        // partially expanded to expanded (seen on _Ligne_), so no sheet here
        // starts half open.
        skipPartiallyExpanded
      >
        <RNHostView matchContents={{ vertical: true }}>
          <View>
            <Text
              accessibilityRole="header"
              style={[
                textStyle("headlineSmall"),
                styles.title,
                { color: colors.onSurface },
              ]}
            >
              {NAMES[which]}
            </Text>
            <ScrollView
              style={{
                maxHeight: hasApply(which) ? maxHeight - APPLY_ROW : maxHeight,
              }}
            >
              <SheetBody which={which} draft={draft} ctx={ctx} send={send} />
            </ScrollView>
            {hasApply(which) ? (
              <View style={styles.apply}>
                <Button
                  variant="primary"
                  label={C.apply}
                  fullWidth
                  onPress={() => send({ type: "apply" })}
                />
              </View>
            ) : null}
          </View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
  );
}

function SheetBody({
  which,
  draft,
  ctx,
  send,
}: {
  which: ChipKey;
  /** The sheet's ticks (the applied filters when it opened, then each tick). */
  draft: ActivityFilters;
  ctx: SearchContext;
  send: (event: SheetEvent) => void;
}) {
  const tick = (list: TickList) => (value: string) =>
    send({ type: "tick", list, value });
  if (which === "period") {
    return (
      <View style={styles.pad}>
        <RadioGroup<Period>
          legend={C.periodChip}
          options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
          value={draft.period}
          onChange={(period) => send({ type: "period", period })}
        />
      </View>
    );
  }
  if (which === "types") {
    return (
      <Checks<TypeFilter>
        options={TYPE_FILTERS.map((t) => ({ value: t, label: C.types[t] }))}
        chosen={draft.types}
        onToggle={tick("types")}
      />
    );
  }
  if (which === "lines") {
    const lines = [...ctx.lines.values()]
      .filter((l) => l.archivedAt === null)
      .sort(
        (a, b) =>
          (ctx.groups.get(a.groupId)?.sortOrder ?? 0) -
            (ctx.groups.get(b.groupId)?.sortOrder ?? 0) ||
          a.sortOrder - b.sortOrder,
      );
    return (
      <Checks<LineChoice>
        options={[
          { value: UNPLANNED, label: C.unplanned },
          ...lines.map((l) => ({ value: l.id, label: l.name })),
        ]}
        chosen={draft.lines}
        onToggle={tick("lines")}
      />
    );
  }
  if (which === "tags") {
    const tags = [...ctx.tags.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "fr"),
    );
    return (
      <Checks<Id>
        options={tags.map((t) => ({ value: t.id, label: t.name }))}
        chosen={draft.tags}
        onToggle={tick("tags")}
      />
    );
  }
  // Accounts, each followed by its pots.
  const accounts = [...ctx.accounts.values()]
    .filter((a) => a.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const pots = [...ctx.pots.values()]
    .filter((p) => p.archivedAt === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <View>
      {accounts.map((account) => (
        <View key={account.id}>
          <Checks<Id>
            options={[{ value: account.id, label: account.name }]}
            chosen={draft.accounts}
            onToggle={tick("accounts")}
          />
          <View style={styles.indent}>
            <Checks<Id>
              options={pots
                .filter((p) => p.accountId === account.id)
                .map((p) => ({ value: p.id, label: p.name }))}
              chosen={draft.pots}
              onToggle={tick("pots")}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

function Checks<V extends string>({
  options,
  chosen,
  onToggle,
}: {
  options: { value: V; label: string }[];
  chosen: V[];
  onToggle: (value: V) => void;
}) {
  return (
    <View style={styles.pad}>
      {options.map((o) => (
        <Checkbox
          key={o.value}
          label={o.label}
          checked={chosen.includes(o.value)}
          onChange={() => onToggle(o.value)}
        />
      ))}
    </View>
  );
}

/** _Pas de connexion : recherche sur les 13 derniers mois._ under the chips. */
export function OfflineScope() {
  const { colors } = useTheme();
  return (
    <Text
      style={[
        textStyle("bodySmall"),
        styles.note,
        { color: colors.onSurfaceVariant },
      ]}
    >
      {C.offlineSearch}
    </Text>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[2],
    paddingHorizontal: space[4],
  },
  host: { position: "absolute", width: 0, height: 0 },
  title: { paddingHorizontal: space[6], paddingBottom: space[2] },
  pad: { paddingHorizontal: space[4], paddingBottom: space[4] },
  indent: { paddingLeft: space[6] },
  apply: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[4],
  },
  note: { paddingHorizontal: space[4], paddingBottom: space[2] },
});
