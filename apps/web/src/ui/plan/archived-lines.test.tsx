// _Lignes archivées_ (`/plan?archived=1`): the way back is the compact
// row's arrow only (RC3), and each row says its group and last amount, not
// _Archivée_ again (WP-17: say a thing once).
import type { Line } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArchivedLines } from "./archived-lines";

const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/[  ]/g, " ")
    .replace(/\s+/g, " ");

const line = {
  ...(W.lines.find((l) => l.kind === "bill") as Line),
  archivedAt: "2026-11-02T10:00:00.000Z",
} as Line;
const group = W.groups.find((g) => g.id === line.groupId);

describe("ArchivedLines", () => {
  const html = renderToStaticMarkup(
    <ArchivedLines
      groups={W.groups}
      lines={[line]}
      onUnarchive={async () => {}}
    />,
  );

  it("a line's own icon in its avatar (D14.6)", () => {
    const own = renderToStaticMarkup(
      <ArchivedLines
        groups={W.groups}
        lines={[{ ...line, icon: "train" }]}
        onUnarchive={async () => {}}
      />,
    );
    expect(own).toContain(">train<");
    expect(own).not.toContain(`>${group?.icon}<`);
  });

  it("has one back arrow, in the compact row", () => {
    expect(html.match(/arrow_back/g)?.length).toBe(1);
    const medium = html.slice(html.indexOf("medium:flex"));
    expect(medium).not.toContain("arrow_back");
  });

  it("says Archivée nowhere in a row: its group and amount instead", () => {
    const rows = plain(html.slice(html.indexOf("<ul")));
    expect(rows).not.toContain("Archivée");
    expect(rows).toContain(group?.name ?? "?");
    expect(rows).toMatch(/· \d[\d ,]* €/);
  });

  it("unarchives by name", () => {
    expect(html).toContain(`aria-label="Désarchiver ${line.name}"`);
  });
});
