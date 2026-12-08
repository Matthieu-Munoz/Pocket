// The book and @pocket/shared say the same words (R15, R35): the group icon
// names and theme titles in 07-iconography § Group icons, and every message a
// shared schema gives, in 09-content § Errors. Runs on the merged tree.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  GROUP_ICON_THEMES,
  groupCreateSchema,
  groupIconLabel,
  isoDateSchema,
  schemaMessages,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";

const book = (file: string) =>
  readFileSync(
    fileURLToPath(new URL(`../../../../docs/design/${file}`, import.meta.url)),
    "utf8",
  );

/** The rows of the first Markdown table after `heading`, as cell arrays. */
function table(md: string, heading: string): string[][] {
  const lines = md.slice(md.indexOf(heading)).split("\n");
  const start = lines.findIndex((l) => l.startsWith("|"));
  const rows: string[][] = [];
  for (const l of lines.slice(start + 2)) {
    if (!l.startsWith("|")) break;
    rows.push(
      l
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim()),
    );
  }
  return rows;
}

/** _A_, _B_ → ["A", "B"]. */
const italics = (cell = "") =>
  [...cell.matchAll(/_([^_]+)_/g)].map((m) => m[1] ?? "");

describe("07-iconography § Group icons and groupIconLabel", () => {
  const rows = table(book("07-iconography.md"), "## Group icons");
  const header = book("07-iconography.md")
    .slice(book("07-iconography.md").indexOf("## Group icons"))
    .split("\n")
    .find((l) => l.startsWith("|"));

  it("names every icon as the code does, in the same order", () => {
    const icon = rows.map((r) => r.find((c) => /^`[a-z_]+`$/.test(c)));
    const nom = rows.map((r) => italics(r.at(-1))[0]);
    const code = GROUP_ICON_THEMES.flatMap((t) => [...t.icons]);
    expect(icon.map((c) => c?.slice(1, -1))).toEqual(code);
    expect(nom).toEqual(code.map(groupIconLabel));
  });

  it("gives each theme the French title the picker shows", () => {
    expect(header).toContain("Titre");
    const col = header
      ?.slice(1, -1)
      .split("|")
      .map((c) => c.trim())
      .indexOf("Titre") as number;
    const titles = rows.map((r) => italics(r[col])[0]).filter(Boolean);
    expect(titles).toEqual(GROUP_ICON_THEMES.map((t) => t.label));
  });
});

describe("09-content § Errors and the shared schemas' messages", () => {
  const content = book("09-content.md");
  const checks = table(content, "#### Checks the API also makes");

  it("lists every message a shared schema can give", () => {
    for (const m of schemaMessages()) expect(content).toContain(`_${m}_`);
  });

  it("promises only messages the API gives", () => {
    const allowed = new Set(schemaMessages());
    for (const [, copy] of checks)
      for (const m of italics(copy)) expect(allowed).toContain(m);
  });

  const said = (r: { error?: { issues: { message: string }[] } }) =>
    r.error?.issues[0]?.message;
  const row = (start: string) =>
    italics(checks.find(([check = ""]) => check.startsWith(start))?.[1]);

  it("an impossible date says what the book says", () => {
    expect(row("A date that isn")).toEqual([
      said(isoDateSchema.safeParse("2026-02-30")),
    ]);
  });

  it("a group without an icon says what the book says", () => {
    const m = said(
      groupCreateSchema.safeParse({
        name: "Logement",
        color: "ardoise",
      }),
    );
    expect(m).toBe("La requête est invalide.");
    const promised = checks.filter(([, copy]) =>
      italics(copy).includes(m ?? ""),
    );
    expect(promised.length).toBeGreaterThan(0);
    expect(content).not.toContain("_Choisis une icône_");
  });
});
