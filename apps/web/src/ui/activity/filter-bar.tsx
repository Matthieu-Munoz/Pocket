"use client";

import {
  type Account,
  CLOSE_COPY,
  formatMonth,
  formatRange,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type Pot,
  type Tag,
  TRANSACTION_TYPE_FILTERS,
} from "@pocket/shared";
import { type CSSProperties, Fragment, useId, useState } from "react";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Chip } from "@/ui/system/chip";
import { Icon } from "@/ui/system/icon";
import { RadioGroup } from "@/ui/system/radio-group";
import { ScrollRow } from "@/ui/system/scroll-row";
import { FilterPicker } from "./filter-picker";
import {
  type ActivityQuery,
  chipLabel,
  filterCount,
  isSearching,
  PERIOD_LABELS,
  PERIODS,
  TYPE_LABELS,
  withoutFilters,
} from "./query";

type Filter = "period" | "line" | "tag" | "account" | "type";

export type FilterBarProps = {
  query: ActivityQuery;
  lines: readonly Line[];
  groups: readonly Group[];
  accounts: readonly Pick<Account, "id" | "name" | "archivedAt">[];
  pots: readonly Pick<Pot, "id" | "name" | "accountId" | "archivedAt">[];
  tags: readonly Tag[];
  /** Applies a new query (a navigation: Back undoes it). */
  onChange: (next: ActivityQuery) => void;
};

const toggle = <T,>(list: readonly T[], value: T, on: boolean): T[] =>
  on
    ? [...list.filter((v) => v !== value), value]
    : list.filter((v) => v !== value);

/**
 * The filter chips under the search (activity.md § Search and filters), in
 * one row that scrolls sideways and shows it (`ScrollRow`): _Période_, _Ligne_ (with _Hors plan_),
 * _Étiquette_, _Compte_, _Type_. On the month view the header sets the
 * period, so _Période_ shows only while a search or a filter is active,
 * when results cover every month (bars spec, B9 as amended). Unset: `expand_more`; set: selected with its
 * value and `close`, which clears it. _Effacer les filtres_ ends the row once
 * two or more are set.
 */
export function FilterBar({
  query,
  lines,
  groups,
  accounts,
  pots,
  tags,
  onChange,
}: FilterBarProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const anchor = (f: Filter) => `--filtre-${baseId}-${f}`;
  const [open, setOpen] = useState<Filter | null>(null);
  const set = (patch: Partial<ActivityQuery>) =>
    onChange({ ...query, ...patch, tx: null });

  const lineName = (id: Id) => lines.find((l) => l.id === id)?.name ?? "";
  const accountName = (id: Id) => accounts.find((a) => a.id === id)?.name ?? "";
  const potName = (id: Id) => pots.find((p) => p.id === id)?.name ?? "";
  const tagName = (id: Id) => tags.find((t) => t.id === id)?.name ?? "";

  const periodValue =
    query.period === null
      ? []
      : query.period === "custom"
        ? [
            query.from && query.to
              ? formatRange({ start: query.from, end: query.to })
              : formatRange({
                  start: (query.from ?? query.to) as IsoDate,
                  end: (query.to ?? query.from) as IsoDate,
                }),
          ]
        : query.period === "counted"
          ? query.month
            ? [formatMonth(query.month, "long")]
            : []
          : [PERIOD_LABELS[query.period]];

  const chips: {
    filter: Filter;
    name: string;
    values: string[];
    clear: Partial<ActivityQuery>;
    disabled?: boolean;
  }[] = [
    // _Ajoutée après clôture_ fixes the month: no _Période_ beside it.
    ...(isSearching(query) && !query.afterClose
      ? [
          {
            filter: "period" as const,
            name: "Période",
            values: periodValue,
            clear: { period: null, from: null, to: null },
          },
        ]
      : []),
    {
      filter: "line",
      name: "Ligne",
      values: [
        ...(query.unplanned ? ["Hors plan"] : []),
        ...query.lines.map(lineName),
      ],
      clear: { lines: [], unplanned: false },
    },
    {
      filter: "tag",
      name: "Étiquette",
      values: query.tags.map(tagName),
      clear: { tags: [] },
      disabled: tags.length === 0 && query.tags.length === 0,
    },
    {
      filter: "account",
      name: "Compte",
      values: [...query.accounts.map(accountName), ...query.pots.map(potName)],
      clear: { accounts: [], pots: [] },
    },
    {
      filter: "type",
      name: "Type",
      values: query.types.map((t) => TYPE_LABELS[t]),
      clear: { types: [] },
    },
  ];

  const sortedGroups = [...groups].sort((a, b) => a.sortOrder - b.sortOrder);
  const shownLines = (groupId: string) =>
    lines
      .filter(
        (l) =>
          l.groupId === groupId &&
          (l.archivedAt === null || query.lines.includes(l.id)),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  const shownAccounts = accounts.filter(
    (a) => a.archivedAt === null || query.accounts.includes(a.id as Id),
  );
  const potsOf = (accountId: string) =>
    pots.filter(
      (p) =>
        p.accountId === accountId &&
        (p.archivedAt === null || query.pots.includes(p.id as Id)),
    );

  const picker = (filter: Filter) => {
    switch (filter) {
      case "period":
        return (
          <RadioGroup
            legend="Période"
            className="[&>legend]:sr-only"
            options={PERIODS.map((p) => ({
              value: p,
              label: PERIOD_LABELS[p],
            }))}
            value={
              query.period === "custom" || query.period === "counted"
                ? null
                : query.period
            }
            onChange={(period) => {
              setOpen(null);
              set({ period, from: null, to: null });
            }}
          />
        );
      case "line":
        return (
          <>
            <Checkbox
              label="Hors plan"
              checked={query.unplanned}
              onChange={(on) => set({ unplanned: on })}
            />
            {sortedGroups.map((group) => {
              const list = shownLines(group.id);
              if (list.length === 0) return null;
              return (
                <Fragment key={group.id}>
                  <p className="px-4 pt-3 pb-1 text-title-small text-on-surface-variant">
                    {group.name}
                  </p>
                  {list.map((line) => (
                    <Checkbox
                      key={line.id}
                      label={line.name}
                      checked={query.lines.includes(line.id as Id)}
                      onChange={(on) =>
                        set({ lines: toggle(query.lines, line.id as Id, on) })
                      }
                    />
                  ))}
                </Fragment>
              );
            })}
          </>
        );
      case "tag":
        return tags.map((tag) => (
          <Checkbox
            key={tag.id}
            label={tag.name}
            checked={query.tags.includes(tag.id as Id)}
            onChange={(on) =>
              set({ tags: toggle(query.tags, tag.id as Id, on) })
            }
          />
        ));
      case "account":
        return shownAccounts.map((account) => (
          <Fragment key={account.id}>
            <Checkbox
              label={account.name}
              checked={query.accounts.includes(account.id as Id)}
              onChange={(on) =>
                set({
                  accounts: toggle(query.accounts, account.id as Id, on),
                })
              }
            />
            {/* Pots under their account, indented (patterns § Pickers). */}
            {potsOf(account.id).map((pot) => (
              <Checkbox
                key={pot.id}
                className="ps-6"
                label={pot.name}
                checked={query.pots.includes(pot.id as Id)}
                onChange={(on) =>
                  set({ pots: toggle(query.pots, pot.id as Id, on) })
                }
              />
            ))}
          </Fragment>
        ));
      case "type":
        return TRANSACTION_TYPE_FILTERS.map((type) => (
          <Checkbox
            key={type}
            label={TYPE_LABELS[type]}
            checked={query.types.includes(type)}
            onChange={(on) => set({ types: toggle(query.types, type, on) })}
          />
        ));
    }
  };

  return (
    <div className="-mx-4 medium:mx-0">
      <ScrollRow className="gap-2 px-4 py-2 medium:px-0">
        {query.afterClose ? (
          // Opened from _Modifié après clôture_ (wave 5d, decision 1): set,
          // with nothing to pick; pressing it or its `close` clears it.
          <Chip
            selected
            onClick={() => set({ afterClose: false })}
            onRemove={() => set({ afterClose: false })}
          >
            {CLOSE_COPY.afterClose}
          </Chip>
        ) : null}
        {chips.map((chip) => {
          const isSet = chip.values.length > 0;
          const label = chipLabel(chip.name, chip.values);
          return (
            <Fragment key={chip.filter}>
              <Chip
                selected={isSet}
                disabled={chip.disabled}
                aria-haspopup="dialog"
                style={{ anchorName: anchor(chip.filter) } as CSSProperties}
                onClick={() => setOpen(chip.filter)}
                onRemove={isSet ? () => set(chip.clear) : undefined}
              >
                {isSet ? (
                  label
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {label}
                    <Icon
                      name="expand_more"
                      size={18}
                      className="-me-2 max-[24.375rem]:me-0"
                    />
                  </span>
                )}
              </Chip>
              <FilterPicker
                open={open === chip.filter}
                onClose={() => setOpen((o) => (o === chip.filter ? null : o))}
                title={chip.name}
                anchor={anchor(chip.filter)}
              >
                {open === chip.filter ? picker(chip.filter) : null}
              </FilterPicker>
            </Fragment>
          );
        })}
        {filterCount(query) >= 2 ? (
          <Button
            variant="text"
            className="shrink-0"
            onClick={() => onChange({ ...withoutFilters(query), tx: null })}
          >
            Effacer les filtres
          </Button>
        ) : null}
      </ScrollRow>
    </div>
  );
}
