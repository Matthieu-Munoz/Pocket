// Two devices of one name (_Chrome sur Windows_ twice): the meta adds the
// day each was added, so the one to remove can be told (devices.md; G-18).
import {
  addedMeta,
  type Device,
  type DeviceRow,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";

/** `rows` (`deviceRows` of `devices`), each row that shares its name with _ · ajouté le 12 déc._ */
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
