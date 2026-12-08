// Activity's filter chips (activity.md § Search and filters): _Période_,
// _Ligne_, _Étiquette_, _Compte_, _Type_ in one row that scrolls sideways.
// A set chip is selected, shows its value (_Ligne : Courses_) and ends with
// `close`, which clears it; tapping its body reopens its picker, a bottom
// sheet. _Effacer les filtres_ ends the row once two or more are set.
import { ModalBottomSheet, RNHostView } from "@expo/ui/jetpack-compose";
import type { Id } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { useState } from "react";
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
  type ActivityFilters,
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

type ChipKey = "period" | "lines" | "tags" | "accounts" | "types";
const ORDER: ChipKey[] = ["period", "lines", "tags", "accounts", "types"];
const NAMES: Record<ChipKey, string> = {
  period: C.periodChip,
  lines: C.lineChip,
  tags: C.tagChip,
  accounts: C.accountChip,
  types: C.typeChip,
};

function isSet(f: ActivityFilters, key: ChipKey): boolean {
  if (key === "period") return f.period !== null;
  if (key === "accounts") return f.accounts.length + f.pots.length > 0;
  return f[key].length > 0;
}

function cleared(f: ActivityFilters, key: ChipKey): ActivityFilters {
  if (key === "period") return { ...f, period: null };
  if (key === "accounts") return { ...f, accounts: [], pots: [] };
  return { ...f, [key]: [] };
}

const toggle = <T,>(list: T[], value: T): T[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export function FilterChips({
  filters,
  ctx,
  onChange,
}: {
  filters: ActivityFilters;
  ctx: SearchContext;
  onChange: (f: ActivityFilters) => void;
}) {
  const [open, setOpen] = useState<ChipKey | null>(null);
  const labels = chipLabels(filters, ctx);
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {ORDER.map((key) => {
          const set = isSet(filters, key);
          return (
            <Chip
              key={key}
              label={labels[key]}
              selected={set}
              onPress={() => setOpen(key)}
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
      {open ? (
        <FilterSheet
          which={open}
          filters={filters}
          ctx={ctx}
          onChange={onChange}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </>
  );
}

/** One chip's picker in a modal bottom sheet titled with the chip's name. */
function FilterSheet({
  which,
  filters,
  ctx,
  onChange,
  onClose,
}: {
  which: ChipKey;
  filters: ActivityFilters;
  ctx: SearchContext;
  onChange: (f: ActivityFilters) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Full height minus the status bar, the handle's 48dp and the title's row.
  const maxHeight =
    height - insets.top - size.touchTarget - size.topAppBarSmall;
  return (
    <PocketHost style={styles.host} pointerEvents="none">
      <ModalBottomSheet
        onDismissRequest={onClose}
        containerColor={colors.surfaceContainerLow}
        skipPartiallyExpanded={which === "period" || which === "types"}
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
            <ScrollView style={{ maxHeight }}>
              <SheetBody
                which={which}
                filters={filters}
                ctx={ctx}
                onChange={onChange}
              />
            </ScrollView>
          </View>
        </RNHostView>
      </ModalBottomSheet>
    </PocketHost>
  );
}

function SheetBody({
  which,
  filters,
  ctx,
  onChange,
}: {
  which: ChipKey;
  filters: ActivityFilters;
  ctx: SearchContext;
  onChange: (f: ActivityFilters) => void;
}) {
  if (which === "period") {
    return (
      <View style={styles.pad}>
        <RadioGroup<Period>
          legend={C.periodChip}
          options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))}
          value={filters.period}
          onChange={(period) => onChange({ ...filters, period })}
        />
      </View>
    );
  }
  if (which === "types") {
    return (
      <Checks<TypeFilter>
        options={TYPE_FILTERS.map((t) => ({ value: t, label: C.types[t] }))}
        chosen={filters.types}
        onToggle={(t) =>
          onChange({ ...filters, types: toggle(filters.types, t) })
        }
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
        chosen={filters.lines}
        onToggle={(id) =>
          onChange({ ...filters, lines: toggle(filters.lines, id) })
        }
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
        chosen={filters.tags}
        onToggle={(id) =>
          onChange({ ...filters, tags: toggle(filters.tags, id) })
        }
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
            chosen={filters.accounts}
            onToggle={(id) =>
              onChange({ ...filters, accounts: toggle(filters.accounts, id) })
            }
          />
          <View style={styles.indent}>
            <Checks<Id>
              options={pots
                .filter((p) => p.accountId === account.id)
                .map((p) => ({ value: p.id, label: p.name }))}
              chosen={filters.pots}
              onToggle={(id) =>
                onChange({ ...filters, pots: toggle(filters.pots, id) })
              }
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
  note: { paddingHorizontal: space[4], paddingBottom: space[2] },
});
