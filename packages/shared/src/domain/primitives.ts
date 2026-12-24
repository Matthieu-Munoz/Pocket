import { z } from "zod";
import { SCHEMA_MESSAGES } from "./messages";

export type { Cents } from "../money";

// Civil dates and budget-month keys are plain strings, validated and branded.
// Date arithmetic is done on day numbers, never with Date objects, so the
// engine gives the same answer in every time zone.

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Up to 2199. A stored month or date outside it is no budget's: its record is
// kept aside, and a walk over months always ends.
const FIRST_YEAR = 1;
const LAST_YEAR = 2199;
const MONTH_KEY = /^(?!0000)([01]\d{3}|2[01]\d{2})-(0[1-9]|1[0-2])$/;
const RULE_MONTH = /^(19[7-9]\d|2[01]\d{2})-(0[1-9]|1[0-2])$/;

export function lastDayOfMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function isRealDate(s: string): boolean {
  const m = ISO_DATE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < FIRST_YEAR || y > LAST_YEAR) return false;
  return mo >= 1 && mo <= 12 && d >= 1 && d <= lastDayOfMonth(y, mo);
}

/**
 * A civil date, `YYYY-MM-DD`, up to 2199. From year 1: a date field takes a
 * year typed on two digits (`0026`), and what was typed is never changed.
 */
export const isoDateSchema = z
  .string()
  .refine(isRealDate, { message: SCHEMA_MESSAGES.invalidDate })
  .brand<"IsoDate">();
export type IsoDate = z.infer<typeof isoDateSchema>;

/** A budget month, named after the calendar month it starts in: `YYYY-MM`, up to 2199, from year 1 as a date. */
export const monthKeySchema = z.string().regex(MONTH_KEY).brand<"MonthKey">();
export type MonthKey = z.infer<typeof monthKeySchema>;
/**
 * The month a start-day rule begins in, from 1970: never typed, and where
 * every walk over a budget's months starts.
 */
export const ruleMonthSchema = z.string().regex(RULE_MONTH).brand<"MonthKey">();
/** The last month a budget can hold: where an open-ended walk stops. */
export const LAST_MONTH = `${LAST_YEAR}-12` as MonthKey;

export const idSchema = z.uuid().brand<"Id">();
export type Id = z.infer<typeof idSchema>;

/** ISO weekday: 1 Monday … 7 Sunday. */
export const isoWeekdaySchema = z.int().min(1).max(7);

// ---- day numbers (days since 1970-01-01), Hinnant's civil algorithms ----

function daysFromCivil(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z0: number): [number, number, number] {
  const z1 = z0 + 719468;
  const era = Math.floor(z1 / 146097);
  const doe = z1 - era * 146097;
  const yoe = Math.floor(
    (doe -
      Math.floor(doe / 1460) +
      Math.floor(doe / 36524) -
      Math.floor(doe / 146096)) /
      365,
  );
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d];
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function parseIsoDate(date: IsoDate): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y as number, m as number, d as number];
}

export function makeIsoDate(year: number, month: number, day: number): IsoDate {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}` as IsoDate;
}

export function toDayNumber(date: IsoDate): number {
  return daysFromCivil(...parseIsoDate(date));
}

export function fromDayNumber(n: number): IsoDate {
  return makeIsoDate(...civilFromDays(n));
}

export function addDays(date: IsoDate, n: number): IsoDate {
  return fromDayNumber(toDayNumber(date) + n);
}

/** b − a, in days. */
export function diffDays(a: IsoDate, b: IsoDate): number {
  return toDayNumber(b) - toDayNumber(a);
}

/** 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: IsoDate): number {
  // 1970-01-01 was a Thursday (4).
  return ((((toDayNumber(date) + 3) % 7) + 7) % 7) + 1;
}

export function monthOf(date: IsoDate): MonthKey {
  return date.slice(0, 7) as MonthKey;
}

export function parseMonthKey(month: MonthKey): [number, number] {
  const [y, m] = month.split("-").map(Number);
  return [y as number, m as number];
}

/** Months since year 0: two months compare, and count apart, as numbers. */
export function monthNumber(month: MonthKey): number {
  const [y, m] = parseMonthKey(month);
  return y * 12 + m - 1;
}

export function makeMonthKey(year: number, month: number): MonthKey {
  return `${pad(year, 4)}-${pad(month)}` as MonthKey;
}

// ---- ids ----

let lastMs = -1;
let seq = 0;

type WebCrypto = { getRandomValues(array: Uint8Array): Uint8Array };

/** A UUID v7: time-ordered, generated on any client (offline included). */
export function newId(): Id {
  const bytes = new Uint8Array(16);
  // Web Crypto is in Node, browsers and Hermes; the shared lib has no DOM types.
  (globalThis as unknown as { crypto: WebCrypto }).crypto.getRandomValues(
    bytes,
  );
  let ms = Date.now();
  if (ms <= lastMs) {
    ms = lastMs;
    seq = (seq + 1) & 0xfff;
    if (seq === 0) ms = ++lastMs; // 4096 ids in one ms: borrow the next ms
  } else {
    seq = ((bytes[6] as number) << 4) & 0x7ff; // random start, room to count up
  }
  lastMs = ms;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = 0x70 | ((seq >> 8) & 0x0f);
  bytes[7] = seq & 0xff;
  bytes[8] = 0x80 | ((bytes[8] as number) & 0x3f);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}` as Id;
}

// ---- today ----

/** Today's civil date in a time zone. The only clock-reading helper; keep it out of the engine. */
export function todayIn(timeZone: string, now: Date): IsoDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return makeIsoDate(get("year"), get("month"), get("day"));
}

export const POCKET_TIME_ZONE = "Europe/Paris";
