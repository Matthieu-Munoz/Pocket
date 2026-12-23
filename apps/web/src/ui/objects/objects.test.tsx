// What each object says and which control it is, on the example world's 10
// December (the kit's data). Behaviour in a browser: e2e/objects.spec.ts.
import { OBJECTS_COPY, type SlipView, toDoLabel } from "@pocket/shared";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { objectsData } from "@/app/kit/objects-data";
import {
  AccountPath,
  AccountSheet,
  FigureButton,
  FilledPocket,
  FilledPockets,
  LevelCards,
  PaceRow,
  PaceSheet,
  PaymentSheet,
  Pocket,
  PocketAccountRows,
  PocketDrawing,
  PurchaseSheet,
  RestSheet,
  SlipStack,
  SpendingBars,
  Tickets,
} from ".";

const data = objectsData();
const none = () => {};
const SPACES = /[\u00a0\u202f]/g;
/** With plain spaces. */
const html = (node: ReactElement) =>
  renderToStaticMarkup(node)
    .replace(SPACES, " ")
    .replace(/&#x27;/g, "'");
const accounts = data.accounts;
if (!accounts || !data.tickets || !data.pots || !data.breakdown)
  throw new Error("kit data");
const { tickets, pots, breakdown } = data;

describe("Pocket", () => {
  const page = (id: string) => ({ id, name: `Page ${id}`, content: id });
  it("the hidden page is out of the reading order, the dots name theirs", () => {
    const out = html(<Pocket pages={[page("a"), page("b")]} />);
    expect(out).toContain("<div>a</div>");
    expect(out).toContain('<div inert="">b</div>');
    expect(out).toContain(`aria-label="${OBJECTS_COPY.pages}"`);
    expect(out).toMatch(
      /aria-label="Page a, page 1 sur 2" aria-current="true"/,
    );
    expect(out).not.toMatch(/aria-label="Page b, page 2 sur 2" aria-current/);
  });
  it("each dot keeps the 48dp touch target (WA7)", () => {
    const out = html(<Pocket pages={[page("a"), page("b")]} />);
    expect(out.match(/class="obj-dot [^"]*touch-target/g)).toHaveLength(2);
  });
  it("one page: no dots, its line in their place", () => {
    const out = html(<Pocket pages={[page("a")]} line="Total" />);
    expect(out).not.toContain("<button");
    expect(out).toContain("Total");
    expect(out).not.toContain("data-dots-room");
  });
  it("no dots, no line: their room stays under the last row (D16.2)", () => {
    expect(html(<Pocket pages={[page("a")]} />)).toMatch(
      /data-dots-room="" class="-mb-9.5 h-11"/,
    );
    // A pocket whose filter left one page (Activité, a line selected).
    const one = html(<Pocket dynamic pages={[page("a")]} />);
    expect(one).toContain('hidden=""');
    expect(one).toMatch(/data-dots-room="" class="-mb-9.5 h-11"/);
    expect(html(<Pocket pages={[page("a"), page("b")]} />)).not.toContain(
      "data-dots-room",
    );
  });
});

describe("FigureButton", () => {
  const figure = (
    view = data.figure,
    onOpen: (() => void) | undefined = none,
  ) => html(<FigureButton view={view} month={data.month} onOpen={onOpen} />);
  it("one button, named with its amount; the stroke is drawing", () => {
    const out = figure();
    expect(out).toContain(
      'sr-only">Reste à dépenser, 507 euros 85. Voir le calcul.<',
    );
    expect(out).toContain('aria-haspopup="dialog"');
    expect(out).toContain("obj-stroke");
    expect(out).toMatch(/<h2[^>]*>Reste à dépenser<\/h2>/);
  });
  it("short: the label carries the sign, and what it is for is under it", () => {
    const out = figure(data.short);
    expect(out).toContain('data-figure="short"');
    expect(out).toContain("Il manque");
    expect(out).not.toContain("−");
    expect(out).toContain("pour tenir ton plan jusqu’au 4 janvier");
  });
  it("zero and past: no stroke; ahead: no button at all", () => {
    expect(figure(data.zero)).not.toContain("obj-stroke");
    expect(figure(data.past.figure)).not.toContain("obj-stroke");
    const ahead = figure(data.future.figure);
    expect(ahead).not.toContain("<button");
    expect(ahead).not.toContain("obj-stroke");
  });
});

it("PaceRow: one button, or text ahead", () => {
  const { pace } = data.figure;
  const { pace: ahead } = data.future.figure;
  if (!pace || !ahead) throw new Error("no pace");
  const out = html(<PaceRow view={pace} onOpen={none} />);
  expect(out.match(/<button/g)).toHaveLength(1);
  expect(out).toContain("19,53 €");
  expect(out).toContain("jusqu’à dimanche");
  const text = html(<PaceRow view={ahead} />);
  expect(text).not.toContain("<button");
  expect(text).toContain(`>${ahead.spokenPlain.replace(SPACES, " ")}</span>`);
});

it("PocketAccountRows: every account is a button with its two amounts", () => {
  const out = html(
    <PocketAccountRows
      rows={accounts.rows}
      note={accounts.rowsNote}
      onOpen={none}
    />,
  );
  expect(out.match(/<button/g)).toHaveLength(3);
  expect(out).toContain("1 482,35 €");
  expect(out).toContain("1 253,60 €");
  expect(out).toContain("aujourd’hui, puis au 4 janv.");
});

describe("SlipStack", () => {
  const stack = (slips: readonly SlipView[]) =>
    html(<SlipStack slips={slips} onAct={() => undefined} onAll={none} />);
  it("named with its count; the front slip is read first", () => {
    const out = stack(data.slips);
    expect(out).toContain(`${toDoLabel(2)}</h2>`.replace(SPACES, " "));
    expect(out.indexOf("Électricité")).toBeLessThan(
      out.indexOf("Reprendre 180 €"),
    );
    expect(out).toContain(
      `aria-label="${data.slips[0]?.spoken}"`.replace(SPACES, " "),
    );
  });
  it("from four on, the last one behind counts the others", () => {
    expect(stack(data.manySlips)).toMatch(/et \d autres/);
  });
  it("nothing waiting, nothing drawn", () => {
    // Its room stays, empty, so the pocket glides up to it (WR7).
    expect(stack([])).toMatch(/^<div class="[^"]*"><\/div>$/);
  });
});

describe("SpendingBars", () => {
  const out = html(
    <SpendingBars
      bars={data.lines.bars}
      unplanned={data.lines.unplanned}
      onAction={none}
      onUnplanned={none}
      operationHref={(id) => `/activity?tx=${id}`}
    />,
  );
  it("closed, their panels out of reach, the level in the spoken name", () => {
    expect(out.match(/aria-expanded="false"/g)).toHaveLength(7);
    expect(out.match(/inert=""/g)).toHaveLength(7);
    for (const bar of data.lines.bars)
      expect(out).toContain(`sr-only">${bar.spoken.replace(SPACES, " ")}<`);
  });
  it("the name is 550", () => {
    expect(out).toMatch(/font-\[550\][^>]*>Courses</);
  });
  it("over: hatched, never red", () => {
    // Every bar has its stripes, at rest at the start (M12): one shows them.
    expect(out.match(/obj-hatch/g)).toHaveLength(7);
    expect(out.match(/data-off="true"/g)).toHaveLength(6);
    expect(out).not.toMatch(/(bg|text)-error/);
  });
  it("six months are one image", () => {
    expect(out).toMatch(/role="img" aria-label="[^"]+"/);
  });
});

describe("Tickets", () => {
  const out = html(<Tickets view={tickets} allHref="/ahead" onOpen={none} />);
  it("Point's: every stub dated, no tile to À venir (FO-07, FO-08)", () => {
    const point = html(<Tickets view={tickets} datesEach onOpen={none} />);
    expect(point.match(/>15</g)).toHaveLength(2);
    expect(point).not.toContain("Voir les mois à venir");
  });
  it("each is a button; a day's share one date", () => {
    expect(out.match(/<button/g)).toHaveLength(4);
    expect(out.match(/>15</g)).toHaveLength(1);
    expect(out).toContain('data-joined="first"');
    expect(out).toContain('data-joined="last"');
  });
  it("the last one leads to the months ahead", () => {
    expect(out).toContain('href="/ahead"');
    expect(out).toContain("Voir les mois à venir");
    // It isn't a day: two rows are measured without it.
    expect(out.match(/data-day=/g)).toHaveLength(tickets.days.length);
    expect(out).not.toMatch(/<a [^>]*data-ticket/);
  });
  it("bleeds to the window only on a phone; from 600 it stays in the column (WT7)", () => {
    expect(out).toMatch(/class="[^"]*-mx-4 [^"]*medium:mx-0[^"]*medium:px-0/);
    // The strip names itself for its inside focus ring (objects.css).
    expect(out).toMatch(/<ul class="obj-ticket-strip /);
  });
});

describe("accounts", () => {
  it("AccountPath: a button; below zero it says the day and draws the line", () => {
    const path = html(<AccountPath view={accounts.path} onOpen={none} />);
    expect(path.match(/<button/g)).toHaveLength(1);
    expect(path).not.toContain("stroke-pencil-line");
    if (!data.below) throw new Error("no path");
    const below = html(<AccountPath view={data.below} onOpen={none} />);
    expect(below).toContain("Sous zéro le 28 décembre");
    // Soft, dotted, labelled; never a black rule (D16.12, FH-08).
    expect(below).not.toContain("stroke-on-surface");
    expect(below).toMatch(
      /class="stroke-pencil-line"[^>]*stroke-dasharray="1 4"/,
    );
    expect(below).toMatch(/>0\s€<\/span>/);
  });
  it("AccountPath is only ever a button: no slider branch is left (WA8)", () => {
    const out = html(<AccountPath view={accounts.path} onOpen={none} />);
    expect(out).not.toContain('type="range"');
  });
  it("LevelCards: below zero, the hatch and no level", () => {
    const [card] = accounts.cards;
    if (!card) throw new Error("no card");
    expect(html(<LevelCards cards={[card]} onOpen={none} />)).toContain(
      "obj-level",
    );
    const below = html(
      <LevelCards
        cards={[{ ...card, below: true, level: null }]}
        onOpen={none}
      />,
    );
    expect(below).toContain("obj-hatch");
    expect(below).not.toContain('class="obj-level"');
  });
});

it("FilledPockets: links, filled to their level; later and lid are options", () => {
  const out = html(
    <FilledPockets
      pots={pots.pots}
      all={pots.all}
      allHref="/accounts"
      hrefOf={(pot) => `/pots/${pot.id}`}
    />,
  );
  expect(out.match(/<a /g)?.length).toBeGreaterThanOrEqual(3);
  expect(out).not.toMatch(/obj-pot-(later|lid)/);
  expect(out).toContain('sur 3<span class="money-sep"');
  const [pot] = pots.pots;
  if (!pot) throw new Error("no pot");
  const more = html(
    <FilledPocket pot={{ ...pot, laterLevel: 0.8 }} lid href="/" />,
  );
  expect(more).toMatch(
    /data-some="true" style="block-size:80%" class="m-bar obj-pot-later"/,
  );
  expect(more).toContain("obj-pot-lid");
});

describe("the sheets' insides", () => {
  it("the calculation: each row opens, the total last", () => {
    const out = html(<RestSheet view={breakdown} />);
    expect(out.match(/<details/g)).toHaveLength(breakdown.rows.length);
    expect(out).toContain("507,85 €");
  });
  it("the pace: two figures, then three rates", () => {
    const { pace } = data.figure;
    if (!pace) throw new Error("no pace");
    const out = html(<PaceSheet view={pace} end={data.monthEnd} />);
    expect(out).toContain("Il te resterait le 4 janvier");
    expect(out.match(/<li/g)).toHaveLength(5);
  });
  it("an account: its sum, then its operations", () => {
    const view = accounts.sheets[accounts.mainId];
    if (!view) throw new Error("no sheet");
    const out = html(<AccountSheet view={view} onOperations={none} />);
    expect(out.match(/<li/g)).toHaveLength(view.rows.length);
    expect(out).toContain("Voir les opérations");
  });
  it("a payment: its day, its account, its choices", () => {
    const ticket = tickets.days[0]?.tickets[0];
    if (!ticket) throw new Error("no ticket");
    const out = html(<PaymentSheet ticket={ticket} onChoose={none} />);
    expect(out).toContain("samedi 12 décembre");
    expect(out).toContain("Modifier");
    expect(out).toContain("Pas ce mois-ci");
  });
  it("a purchase asks its price first", () => {
    const out = html(
      <PurchaseSheet input={data.purchase} onAdd={none} onBought={none} />,
    );
    expect(out).toContain("Combien coûte-t-il ?");
    expect(out).toContain('inputMode="decimal"');
    expect(out.match(/disabled=""/g)).toHaveLength(2);
    expect(out.match(/role="radio"/g)).toHaveLength(3);
  });
  it("with no account to log it on, C’est déjà acheté isn't offered", () => {
    const out = html(<PurchaseSheet input={data.purchase} onAdd={none} />);
    expect(out).toContain("Ajouter au plan");
    expect(out).not.toContain("C’est déjà acheté");
  });
});
it("Clôture's pots keep both levels, moved by the choice (450 ms); other tiles don't", () => {
  const [pot] = pots.pots;
  if (!pot) throw Error("no pot");
  const draw = (level: number, laterLevel: number) =>
    html(
      <PocketDrawing
        pot={{ ...pot, level, laterLevel }}
        size="tile"
        choice="p"
      />,
    );
  const still = draw(0.5, 0.5);
  const at = (part: "later" | "level", height: string) =>
    new RegExp(`block-size:${height}%"[^>]*class="m-bar-plan obj-pot-${part}"`);
  // Nothing chosen: the later one waits, equal, under today's.
  expect(still).toMatch(at("later", "50"));
  expect(still).toMatch(at("level", "50"));
  // A leftover: up to 80%; a shortfall: today's goes down to 20%.
  expect(draw(0.5, 0.8)).toMatch(at("later", "80"));
  expect(draw(0.2, 0.5)).toMatch(at("level", "20"));
  // Emptied, it is still there to fill again.
  expect(draw(0, 0.5)).toMatch(at("level", "0"));
  const comptes = html(<PocketDrawing pot={pot} size="tile" />);
  expect(comptes).not.toMatch(/obj-pot-later|m-bar-plan/);
});
it("shares pot artwork without putting another control inside the tile", () => {
  const [pot] = pots.pots;
  if (!pot) throw Error("no pot");
  const trial = { ...pot, level: 0.5, laterLevel: 0.8 };
  const tile = html(<PocketDrawing pot={pot} size="tile" />);
  expect(tile).toContain('data-pot-size="tile"');
  expect(tile).not.toMatch(/<button|<a |obj-pot-(later|lid)/);
  const page = html(<PocketDrawing pot={trial} size="detail" />);
  expect(page).toContain('data-pot-size="detail"');
  expect(page).toMatch(
    /data-some="true" style="block-size:80%" class="m-bar obj-pot-later"/,
  );
  expect(page).toMatch(/style="block-size:50%" class="m-bar obj-pot-level"/);
  expect(
    html(<PocketDrawing pot={{ ...trial, laterLevel: 0.4 }} size="detail" />),
  ).not.toContain("block-size:40%");
  // Nothing chosen yet (Clôture): there, but no higher than today's level.
  expect(
    html(<PocketDrawing pot={{ ...trial, laterLevel: 0.5 }} size="tile" />),
  ).toMatch(/style="block-size:50%" class="m-bar obj-pot-later"/);
  expect(
    html(<PocketDrawing pot={{ ...pot, level: 1 }} size="tile" />),
  ).not.toContain("obj-pot-lid");
  expect(
    html(<PocketDrawing pot={{ ...pot, level: 1 }} size="tile" lid />),
  ).toContain("obj-pot-lid");
});
