// Small French words the Pocket objects share. Not exported from the barrel.
import type { Group } from "../../domain/groups";
import {
  type Cents,
  type Id,
  type IsoDate,
  isoWeekday,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../../domain/primitives";
import { monthName, weekDayName } from "../../format/dates";
import { formatMoney } from "../../format/money";
import { dayOrdinal, plural } from "../../format/words";
import { lineIcon } from "../group-icons";

/** Whether an amount takes the singular (_1 €_, _0 €_, _1 centime_). */
const singular = (cents: Cents) => [0, 1, 100].includes(Math.abs(cents));

/** _prévus_, _prévu_: a past participle after an amount. */
export const agree = (cents: Cents, word: string) =>
  singular(cents) ? word : `${word}s`;

/** _3 dépenses_, _1 dépense_. */
export const count = (n: number, one: string) => `${n} ${plural(n, one)}`;

/** _janvier_: the month, no year (the header says it). */
export const monthWord = (month: MonthKey) =>
  monthName(parseMonthKey(month)[1], "long");

/** _15_, _1er_. */
export function dayNumber(date: IsoDate): string {
  const day = parseIsoDate(date)[2];
  return dayOrdinal(day);
}

/** _15 décembre_. */
export const dayWords = (date: IsoDate) =>
  `${dayNumber(date)} ${monthName(parseIsoDate(date)[1], "long")}`;

/** _mardi_. */
export const weekDay = (date: IsoDate) => weekDayName(isoWeekday(date));

/** Both dates in the same calendar month: a day alone says which. */
export const sameMonth = (a: IsoDate, b: IsoDate) =>
  a.slice(0, 7) === b.slice(0, 7);

/** _1 482,35 €_, _40,00 €_: cents always. */
export const exact = (cents: Cents) =>
  formatMoney(cents, { centsMode: "always" });

/** A line's icon and color: its group's. */
export function groupLook(
  groups: readonly Pick<Group, "id" | "icon" | "color">[],
  groupId: Id | undefined,
): Pick<Group, "icon" | "color"> {
  const group = groups.find((g) => g.id === groupId);
  return {
    icon: group?.icon ?? "more_horiz",
    color: group?.color ?? "ardoise",
  };
}

/** A line's look (D14.6): its own icon, else its pot's (FY-04), else its group's, and its group's color. */
export function lineLook(
  groups: readonly Pick<Group, "id" | "icon" | "color">[],
  line: { groupId?: Id; icon?: string | null; potId?: Id | null },
  pots?: readonly { id: Id; icon: string }[],
): Pick<Group, "icon" | "color"> {
  const look = groupLook(groups, line.groupId);
  return { ...look, icon: lineIcon(line, look, pots) };
}
