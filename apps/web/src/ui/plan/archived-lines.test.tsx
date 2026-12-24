// _Lignes archivées_ (`/plan?archived=1`): the way back is the compact
// row's arrow only (RC3), and each row says its group and last amount, not
// _Archivée_ again (WP-17: say a thing once).
import type { Line, MonthKey } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import type { ComponentProps } from "react";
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

const props: ComponentProps<typeof ArchivedLines> = {
  groups: W.groups,
  archivedGroups: [],
  lines: [line],
  ended: [],
  current: "2026-12" as MonthKey,
  hrefFor: (l) => `/plan?line=${l.id}`,
  menuFor: (l) => [
    { label: "Voir les opérations", href: `/activity?lines=${l.id}` },
    { label: "Supprimer", destructive: true, onSelect: () => {} },
  ],
  onUnarchive: async () => {},
  onUnarchiveGroup: async () => {},
};

describe("ArchivedLines", () => {
  const html = renderToStaticMarkup(<ArchivedLines {...props} />);

  it("a line's own icon in its avatar (D14.6)", () => {
    const own = renderToStaticMarkup(
      <ArchivedLines {...props} lines={[{ ...line, icon: "train" }]} />,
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

  it("each has its menu: its operations, and Supprimer (PL-64)", () => {
    expect(html).toContain(`aria-label="Plus d’actions pour ${line.name}"`);
    expect(html).toContain(`href="/activity?lines=${line.id}"`);
    expect(plain(html)).toContain("Supprimer");
  });

  it("lists a line that ended, which opens its editor (PL-16)", () => {
    const ended = { ...line, id: "ended" as typeof line.id, archivedAt: null };
    const page = renderToStaticMarkup(
      <ArchivedLines
        {...props}
        lines={[]}
        ended={[{ line: ended, last: "2026-06" as MonthKey }]}
      />,
    );
    expect(page).toContain('href="/plan?line=ended"');
    expect(plain(page)).toContain("Terminé en juin");
    expect(page).not.toContain("Désarchiver");
  });

  it("an archived group comes back from here (PL-61)", () => {
    const page = renderToStaticMarkup(
      <ArchivedLines {...props} archivedGroups={W.groups.slice(0, 1)} />,
    );
    expect(plain(page)).toContain("Groupes archivés");
    expect(page).toContain(`aria-label="Désarchiver ${W.groups[0]?.name}"`);
    expect(html).not.toContain("Groupes archivés");
  });
});
