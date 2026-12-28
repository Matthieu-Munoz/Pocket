import {
  DISCOVER_COPY,
  DISCOVERY_EMPTY,
  discoveryTried,
  type IsoDate,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DiscoverScreen } from "./discover-screen";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push() {} }),
  usePathname: () => "/decouvrir",
}));

const state = stateFromWorld(exampleWorld);
const html = (record = DISCOVERY_EMPTY, now: typeof state | null = state) =>
  renderToStaticMarkup(
    <DiscoverScreen
      state={now}
      today={"2026-12-10" as IsoDate}
      record={record}
      words="noted"
      onTest={() => {}}
    />,
  );
/** Each row's markup, by its title. */
const row = (page: string, title: string) =>
  page
    .split(/(?=<(?:a|button) )/)
    .find((part) => part.includes(`>${title}<`)) ?? "";

describe("Découvrir Pocket", () => {
  it("offers the tour again, then every feature under its section", () => {
    const page = html();
    expect(page).toContain(`>${DISCOVER_COPY.title}</h1>`);
    expect(row(page, "Refaire le tour")).toContain('href="/tour#refaire"');
    expect(page.match(/<h2/g)).toHaveLength(5);
    expect(row(page, "Rapports")).toContain('href="/reports"');
    expect(row(page, "Clôture")).toContain('href="/close/2026-11"');
    // Its sheet has no address: a button that says what it opens.
    expect(row(page, "Tester un achat")).toMatch(
      /^<button[^>]*aria-haspopup="dialog"/,
    );
  });

  it("writes what was tried in ink and says so, the rest in pencil", () => {
    expect(row(html(), "Rapports")).toContain("data-pencil");
    expect(row(html(), "Rapports")).not.toContain("déjà essayé");
    const after = row(
      html(discoveryTried(DISCOVERY_EMPTY, "reports")),
      "Rapports",
    );
    expect(after).not.toContain("data-pencil");
    expect(after).toContain("déjà essayé");
    // The budget knows what it already holds.
    expect(row(html(), "Les lignes de ton plan")).toContain("déjà essayé");
  });

  it("keeps its rows, in pencil and unpressable, until the store is read", () => {
    const page = html(DISCOVERY_EMPTY, null);
    expect(page).toContain("data-skeleton");
    expect(page).not.toContain('href="/reports"');
    expect(page).toContain(`>${DISCOVER_COPY.title}</h1>`);
  });
});
