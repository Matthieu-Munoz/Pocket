// The entry options row (pocket-components § Entry options; quick add
// § Screen 2): Pocket chips at the bottom of screen 2, _Compte_ and _Date_,
// then the set extras (_Compte pour décembre_, _Payé avec une poche…_), the
// _Remboursement_ toggle in _Dépense_, then _Note_ and _Étiquettes_. It never scrolls under the thumb: when the chips don't
// fit one line (200 % font) they wrap to a second. Each chip says field and
// value to TalkBack (_Compte : Compte courant_).
import type { MonthKey } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Chip } from "../system/Chip";
import { Icon, type SymbolName } from "../system/Icon";
import { useTheme } from "../theme";
import { ADD_COPY } from "./copy";
import type { Draft } from "./draft";
import { tagsChipLabel } from "./lines";
import { potChipLabel } from "./pot-payment";

export type OptionChip = {
  key: string;
  icon: SymbolName;
  label: string;
  /** What TalkBack says (field and value). */
  spoken: string;
  /** A toggle (_Remboursement_): on or off. Omit for a chip that opens a sheet. */
  selected?: boolean;
  /** Its icon alone, while unset (_Note_, _Étiquettes_: pocket-components § Entry options). */
  iconOnly?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

function SpokenChip({
  spoken,
  selected,
  disabled,
  onPress,
  children,
}: {
  spoken: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const state =
    selected === undefined && !disabled
      ? undefined
      : {
          ...(selected === undefined ? null : { selected }),
          ...(disabled ? { disabled: true } : null),
        };
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityState={state}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={disabled ? undefined : onPress}
    >
      {/* The chip is a button of its own: hidden, so TalkBack stops once. */}
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        {children}
      </View>
    </View>
  );
}

export function OptionsRow({ chips }: { chips: OptionChip[] }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      {chips.map((c) => (
        <SpokenChip
          key={c.key}
          spoken={c.spoken}
          selected={c.selected}
          disabled={c.disabled}
          onPress={c.onPress}
        >
          <Chip
            label={c.label}
            selected={c.selected}
            disabled={c.disabled}
            iconOnly={c.iconOnly ?? false}
            leading={
              <Icon
                name={c.icon}
                size={size.iconInline}
                color={theme.colors.onSurfaceVariant}
              />
            }
            onPress={c.onPress}
            testID={`option-${c.key}`}
          />
        </SpokenChip>
      ))}
    </View>
  );
}

/** _Compte : Compte courant_ */
export function spokenOption(field: string, value: string): string {
  return ADD_COPY.spokenField(field, value);
}

/** The sheets the options row opens. */
export type EntrySheet =
  | "account"
  | "date"
  | "pot"
  | "options"
  | "options-description"
  | "options-tags";

/**
 * The row's chips for a draft: _Compte_ (not on a transfer), _Date_, the
 * set extras (_Compte pour décembre_, _Payé avec une poche…_), _Remboursement_,
 * _Note_, _Étiquettes_. None on a before-Pocket entry.
 */
export function entryOptions(i: {
  draft: Pick<
    Draft,
    "type" | "refund" | "description" | "tags" | "paidFromPotId"
  >;
  beforePocket: boolean;
  /** The draft's account, as the row names it. */
  account: { name: string } | undefined;
  date: { label: string; spoken: string };
  /** _Compte pour décembre_, when it shows. */
  countsFor: MonthKey | null;
  /** The pot an expense is paid from. */
  pot: { name: string } | undefined;
  /** An edit's pot payment whose repay is done: it stays an expense. */
  locked: boolean;
  open: (sheet: EntrySheet) => void;
  /** Toggles it, on the newest draft (not on the one this row shows). */
  onRefund: () => void;
}): OptionChip[] {
  const { draft, open } = i;
  const chips: OptionChip[] = [];
  if (i.beforePocket) return chips;
  if (draft.type !== "transfer" && i.account) {
    chips.push({
      key: "account",
      icon: "account_balance_wallet",
      label: i.account.name,
      spoken: spokenOption(ADD_COPY.account, i.account.name),
      onPress: () => open("account"),
    });
  }
  chips.push({
    key: "date",
    icon: "calendar_today",
    label: i.date.label,
    spoken: spokenOption(ADD_COPY.date, i.date.spoken),
    onPress: () => open("date"),
  });
  if (i.countsFor !== null) {
    const label = ADD_COPY.countsFor(i.countsFor);
    chips.push({
      key: "counts-for",
      icon: "event_repeat",
      label,
      spoken: label,
      onPress: () => open("options"),
    });
  }
  if (draft.type === "expense" && i.pot) {
    const label = potChipLabel(i.pot.name);
    chips.push({
      key: "pot",
      icon: "savings",
      label,
      spoken: label,
      onPress: () => open(i.locked ? "options" : "pot"),
    });
  }
  // _Remboursement_: a toggle, in _Dépense_ only (add.md § Refund). A pot
  // payment already paid back stays an expense, as in _Plus d’options_.
  if (draft.type === "expense") {
    const on = draft.refund;
    chips.push({
      key: "refund",
      icon: "undo",
      label: ADD_COPY.refund,
      spoken: ADD_COPY.refund,
      selected: on,
      disabled: i.locked && draft.paidFromPotId !== null,
      onPress: i.onRefund,
    });
  }
  const description = draft.description.trim();
  chips.push({
    key: "description",
    icon: "notes",
    label: description || ADD_COPY.description,
    iconOnly: description === "",
    spoken: description
      ? spokenOption(ADD_COPY.description, description)
      : ADD_COPY.description,
    onPress: () => open("options-description"),
  });
  const tags = tagsChipLabel(draft.tags);
  chips.push({
    key: "tags",
    icon: "sell",
    label: tags ?? ADD_COPY.tags,
    iconOnly: tags === null,
    spoken: tags
      ? spokenOption(ADD_COPY.tags, draft.tags.join(", "))
      : ADD_COPY.tags,
    onPress: () => open("options-tags"),
  });
  return chips;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: space[4],
    columnGap: space[2],
  },
});
