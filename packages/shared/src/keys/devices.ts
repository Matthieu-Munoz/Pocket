// _Appareils_ (docs/design/screens/devices.md): the rows, this device first
// with _Cet appareil_, the others by last seen (_Vu aujourd’hui_, _Vu hier_,
// _Vu il y a 2 jours_, then _Vu le 3 nov._, in Paris time); the roster a
// pairing hands over; a browser's default label (_Firefox sur Mac_).
import type { Device, DevicePlatform } from "../api/devices";
import { base64urlToBytes } from "../crypto/bytes";
import type { RosterEntry } from "../crypto/types";
import {
  diffDays,
  type Id,
  type IsoDate,
  POCKET_TIME_ZONE,
  parseIsoDate,
  todayIn,
} from "../domain/primitives";
import { formatDayMonth, monthName } from "../format/dates";
import { dayOrdinal } from "../format/words";
import { addedMeta } from "./copy";

// The design names the phone_android and laptop_mac symbols; both apps' icon
// sets hold these two (the keys-ux report asks for the others).
export type DeviceIcon = "smartphone" | "computer";

export type DeviceRow = {
  id: Id;
  label: string;
  platform: DevicePlatform;
  icon: DeviceIcon;
  /** _Cet appareil_, _Vu hier_… */
  meta: string;
  /** _Pixel 6, vu le 3 novembre._ */
  spoken: string;
  isThis: boolean;
};

/** The row's meta for a device last seen at `lastSeenAt`, written and spoken. */
export function seenMeta(
  lastSeenAt: string,
  today: IsoDate,
): { text: string; spoken: string } {
  const day = todayIn(POCKET_TIME_ZONE, new Date(lastSeenAt));
  const ago = diffDays(day, today);
  if (ago <= 0) return { text: "Vu aujourd’hui", spoken: "vu aujourd’hui" };
  if (ago === 1) return { text: "Vu hier", spoken: "vu hier" };
  if (ago < 7) {
    return { text: `Vu il y a ${ago} jours`, spoken: `vu il y a ${ago} jours` };
  }
  const [, month, d] = parseIsoDate(day);
  return {
    text: `Vu le ${formatDayMonth(day)}`,
    spoken: `vu le ${dayOrdinal(d)} ${monthName(month, "long")}`,
  };
}

export const iconFor = (platform: DevicePlatform): DeviceIcon =>
  platform === "web" ? "computer" : "smartphone";

/** The live devices, this one first, then by last seen (newest first). */
export function deviceRows(
  devices: readonly Device[],
  thisDeviceId: Id | null,
  today: IsoDate,
): DeviceRow[] {
  const live = devices.filter((d) => d.revokedAt === null);
  const mine = live.filter((d) => d.id === thisDeviceId);
  const others = live
    .filter((d) => d.id !== thisDeviceId)
    .sort((a, b) => (a.lastSeenAt < b.lastSeenAt ? 1 : -1));
  return [...mine, ...others].map((d) => {
    const isThis = d.id === thisDeviceId;
    const seen = isThis
      ? { text: "Cet appareil", spoken: "cet appareil" }
      : seenMeta(d.lastSeenAt, today);
    return {
      id: d.id,
      label: d.label,
      platform: d.platform,
      icon: iconFor(d.platform),
      meta: seen.text,
      spoken: `${d.label}, ${seen.spoken}.`,
      isThis,
    };
  });
}

/**
 * Two devices of one name (_Chrome sur Windows_ twice): `rows` (`deviceRows`
 * of `devices`), each row that shares its name with _ · ajouté le 12 déc._,
 * so the one to remove can be told (devices.md; G-18).
 */
export function tellApart(
  rows: readonly DeviceRow[],
  devices: readonly Device[],
): DeviceRow[] {
  return rows.map((row) => {
    const device = devices.find((d) => d.id === row.id);
    if (!device || rows.filter((r) => r.label === row.label).length < 2) {
      return row;
    }
    const added = addedMeta(
      todayIn(POCKET_TIME_ZONE, new Date(device.createdAt)),
    );
    return {
      ...row,
      meta: `${row.meta} · ${added.text}`,
      spoken: `${row.spoken.replace(/\.$/, "")}, ${added.spoken}.`,
    };
  });
}

/**
 * The roster a pairing hands over: the live devices with their raw public
 * keys. From the server's list until the encrypted roster record has a
 * command to write it (the report's contract request).
 */
export function rosterFrom(devices: readonly Device[]): RosterEntry[] {
  return devices
    .filter((d) => d.revokedAt === null)
    .map((d) => ({
      deviceId: d.id,
      platform: d.platform,
      label: d.label,
      publicKey: base64urlToBytes(d.publicKey),
    }));
}

const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\/|FxiOS/, "Firefox"],
  [/Chrome\/|CriOS/, "Chrome"],
  [/Safari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

/** _Firefox sur Mac_: a browser's label at registration (editable, _Renommer_). */
export function browserLabel(userAgent: string): string {
  const browser = BROWSERS.find(([re]) => re.test(userAgent))?.[1];
  const system = SYSTEMS.find(([re]) => re.test(userAgent))?.[1];
  if (!browser) return "Navigateur";
  return system ? `${browser} sur ${system}` : browser;
}
