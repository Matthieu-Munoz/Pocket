import { comptesRead, OBJECTS_COPY } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PocketAccountRows } from "./pocket-account-row";
import { SlipList } from "./slip-stack";

const view = comptesRead(stateFromWorld(W), W.today);

it("keeps Home’s title, note and detail buttons, with no route links", () => {
  const rows = view.everyday.others;
  const html = renderToStaticMarkup(
    <PocketAccountRows rows={rows} note="aujourd’hui" onOpen={() => {}} />,
  );
  expect(html).toContain(OBJECTS_COPY.accounts);
  expect(html).toContain("aujourd’hui");
  expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(rows.length);
  expect(html).not.toContain("href=");
});

it("keeps list titles still without a detail to open, and offers a distinct, labelled detail and primary action in Comptes overflow", () => {
  const all = view.slips.all;
  const props = { slips: all, onAct: () => undefined };
  const home = renderToStaticMarkup(<SlipList {...props} />);
  expect(home).not.toContain('aria-haspopup="dialog"');
  const html = renderToStaticMarkup(
    <SlipList {...props} onMore={() => Promise.resolve(undefined)} />,
  );
  expect(html).toContain('aria-haspopup="dialog"');
  expect(html).toContain('data-slip-do=""');
  for (const slip of all) {
    expect(html).toContain(`<span class="sr-only">${slip.detail}</span>`);
    expect(html).toContain(`aria-label="${slip.spoken}"`);
  }
});

it("draws a slip's amounts with the money text's wide thousands blank (FZ-04)", () => {
  const [first] = view.slips.all;
  if (!first) throw new Error("a slip");
  const slip = { ...first, detail: "1 240,79 € de découvert" };
  const html = renderToStaticMarkup(
    <SlipList slips={[slip]} onAct={() => undefined} />,
  );
  expect(html).toContain('<span class="money-sep"> </span>240,79');
});
