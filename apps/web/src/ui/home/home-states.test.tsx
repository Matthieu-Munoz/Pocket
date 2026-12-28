// Home's States table (home.md § States), each row on the example world or a
// change of it: what is drawn and, above all, what isn't.

import {
  type IsoDate,
  type LocalState,
  type MonthKey,
  OBJECTS_COPY,
  TIPS,
} from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WithLocalStore } from "@/ui/plan/local-data.testing";
import { addressParams } from "@/ui/pocket/address";
import { SnackbarProvider } from "@/ui/system/snackbar";
import { HomeBeforeSetup } from "./home-before-setup";
import { type HomeMonth, homeData, homeMonthParam } from "./home-data";
import { HomeScreen } from "./home-screen";
import { HomeFailed, HomeSkeleton } from "./home-skeleton";
import { coverView } from "./home-view";
import { purchaseLine } from "./purchase-test";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh() {}, push() {}, replace() {}, prefetch() {} }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
const device = {
  sync: null,
  tipsSeen: [...TIPS] as (typeof TIPS)[number][],
  mouse: false,
  later: [] as string[],
};
vi.mock("./home-device", () => ({
  useHomeDevice: () => ({ device, tipSeen() {}, putOff: () => () => {} }),
}));
beforeEach(() => {
  device.tipsSeen = [...TIPS];
  device.later = [];
});

const TODAY = "2026-12-10" as IsoDate;
const plain = (s: string) => s.replace(/[  ]/g, " ");

const read = (
  world: Partial<ExampleWorld> = {},
  month: string | null = null,
  today = TODAY,
): HomeMonth => {
  const state: LocalState = stateFromWorld({ ...exampleWorld, ...world });
  const data = homeData(state, { today, month: month as MonthKey | null });
  if (data.kind !== "month") throw new Error("expected a month");
  return data;
};
const draw = (data: HomeMonth) =>
  plain(
    renderToStaticMarkup(
      <WithLocalStore>
        <SnackbarProvider>
          <HomeScreen data={data} />
        </SnackbarProvider>
      </WithLocalStore>,
    ),
  );
/** An unplanned expense today, on the current account. */
const spent = (amount: number): Partial<ExampleWorld> => {
  const [first] = exampleWorld.transactions.filter(
    (t) => t.type === "expense" && t.lineId === null,
  );
  if (!first) throw new Error("no unplanned expense to copy");
  return {
    transactions: [
      ...exampleWorld.transactions,
      {
        ...first,
        id: "0000e2e0-0000-4000-8000-000000000001" as typeof first.id,
        amount,
        date: TODAY,
      },
    ],
  };
};
const SECTIONS = [
  OBJECTS_COPY.lines,
  OBJECTS_COPY.upcoming,
  OBJECTS_COPY.accounts,
];
const sections = (html: string) =>
  SECTIONS.filter((title) =>
    new RegExp(`<h2[^>]*text-on-surface[^>]*>${title}</h2>`).test(html),
  );

describe("Home's data", () => {
  it("décembre: 507,85 €; no loan takes a bill; the pots say what they can give", () => {
    const data = read();
    expect(data.info.month).toBe("2026-12");
    expect(plain(data.objects.figure.text)).toBe("507,85 €");
    const loans = exampleWorld.accounts.filter((a) => a.kind === "loan");
    expect(data.payers.length).toBeGreaterThan(0);
    for (const loan of loans)
      expect(data.payers.map((a) => a.id)).not.toContain(loan.id);
    for (const pot of data.potsLeft)
      expect(typeof pot.available).toBe("number");
  });
  it("a purchase is tested on today's month, whichever is shown", () => {
    const now = read().objects.purchase;
    expect(now.forecast).toBe(50785);
    expect(read({}, "2027-01").objects.purchase).toEqual(now);
    expect(read({}, "2026-11").objects.purchase).toEqual(now);
  });
  it("another month by its parameter; an unknown one is today's", () => {
    expect(homeMonthParam("2026-11")).toBe("2026-11");
    expect(homeMonthParam(["nope"])).toBeNull();
    expect(homeMonthParam(undefined)).toBeNull();
  });
});

describe("Home, this month", () => {
  it("the headings, in reading order", () => {
    const heads = [...draw(read()).matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map(
      (m) => m[1],
    );
    // The header's closed dialog comes first.
    expect(heads.slice(1, 6)).toEqual([
      "À faire, 2",
      "Reste à dépenser",
      ...SECTIONS,
    ]);
  });

  it("nothing waiting: the pocket is closed, and nothing says so", () => {
    const html = draw(
      read({
        pendingTransfers: [],
        lines: exampleWorld.lines.map((l) =>
          l.id === X.lines.electricite ? { ...l, automatic: true } : l,
        ),
      }),
    );
    expect(html).not.toContain("data-slip-front");
    expect(html).not.toContain(OBJECTS_COPY.toDo);
  });

  it("four things or more: two named, the last one counts the rest", () => {
    device.tipsSeen = [];
    const [transfer] = exampleWorld.pendingTransfers;
    if (!transfer) throw new Error("no transfer");
    const purchase = exampleWorld.transactions.find(
      (t) => t.id === transfer.sourceTransactionId,
    );
    if (!purchase) throw new Error("Missing repayment source");
    const purchases = [1, 2, 3].map((n) => ({
      ...purchase,
      id: `0000e2e0-0000-4000-8000-0000000000b${n}` as typeof purchase.id,
    }));
    const html = draw(
      read({
        transactions: [...exampleWorld.transactions, ...purchases],
        pendingTransfers: purchases.map(({ id }, n) => ({
          ...transfer,
          sourceTransactionId: id,
          id: `0000e2e0-0000-4000-8000-0000000000a${n}` as typeof transfer.id,
        })),
      }),
    );
    expect(html).toMatch(/À faire, \d/);
    expect(html).toMatch(/>et \d autres</);
  });

  it("short: what is missing on the hatch, no pace, and its slip in front", () => {
    const html = draw(read(spent(56000)));
    expect(html).toContain("Il manque");
    expect(html).toContain('data-figure="short"');
    expect(html).not.toContain("par jour");
    expect(html.slice(html.indexOf("data-slip-front"))).toMatch(
      /^[\s\S]*?Le mois est trop juste/,
    );
  });

  it("zero: no stroke and no pace", () => {
    const html = draw(read(spent(50785)));
    expect(html).toContain("Ton plan utilise tout le budget.");
    expect(html).not.toContain("obj-stroke");
    expect(html).not.toContain("par jour");
  });

  it("first use: the tips behind what needs you, and no empty section", () => {
    device.tipsSeen = [];
    expect(draw(read())).toContain("Voici ton reste");
    const html = draw(read({ accounts: [], pots: [], pendingTransfers: [] }));
    expect(sections(html)).toEqual([OBJECTS_COPY.lines, OBJECTS_COPY.upcoming]);
    // One page: no dots.
    expect(html).not.toContain("obj-dot");
  });

  it("no spending line: one sentence and the way to add one", () => {
    const html = draw(
      read({ lines: exampleWorld.lines.filter((l) => l.kind !== "spending") }),
    );
    expect(html).toContain(OBJECTS_COPY.noLines);
    expect(html).toContain('href="/plan#line=new"');
  });

  it("nothing left to come: the sentence, then the last ticket", () => {
    const html = draw(
      read({ lines: exampleWorld.lines.filter((l) => l.kind === "spending") }),
    );
    expect(html).toContain("Plus rien à venir avant le 4 janvier");
    expect(html).toContain('href="/ahead"');
    expect(html).not.toContain("data-ticket=");
  });

  it("the last day: no pace, it would repeat the figure", () => {
    const html = draw(read({}, null, "2027-01-04" as IsoDate));
    expect(html).toContain("Reste à dépenser");
    expect(html).not.toContain("par jour");
  });
});

describe("Home, another month", () => {
  it("future: the pencil pocket, the pace as text, the planned bars", () => {
    const html = draw(read({}, "2027-01"));
    expect(html).toContain('data-look="future"');
    expect(html).toContain("Reste prévu");
    expect(html).toContain("par jour");
    expect(html).not.toContain("data-slip-front");
    expect(sections(html)).toEqual([OBJECTS_COPY.lines]);
  });
  it("past and closed: the night pocket, where it went, no slip", () => {
    const html = draw(read({}, "2026-11"));
    expect(html).toContain('data-look="past"');
    expect(html).toContain("Il restait");
    expect(html).toContain("Partis dans la poche Voyage");
    expect(html).not.toContain("data-slip-front");
    expect(sections(html)).toEqual([OBJECTS_COPY.lines]);
  });
  it("past and open: the night pocket with the one slip that closes it", () => {
    const html = draw(
      read({ closes: exampleWorld.closes.slice(0, -1) }, "2026-11"),
    );
    expect(html).toContain('data-look="past"');
    expect(html).toContain("À faire, 1");
    expect(html).toContain("Clôturer");
    expect(sections(html)).toEqual([OBJECTS_COPY.lines]);
  });
});

/** The bar named `name`, to the next one's start. */
const barOf = (html: string, id: string) =>
  html
    .split('data-bar="')
    .find((part) => part.startsWith(id))
    ?.split("</section>")[0] ?? "";

describe("what Home names opens it", () => {
  const unplanned = exampleWorld.transactions.filter(
    (t) => t.type === "expense" && t.lineId === null,
  );

  it("Hors plan: each expense opens its operation, and it has Opérations (TD-26, TD-27)", () => {
    const bar = barOf(draw(read()), "unplanned");
    const links = [...bar.matchAll(/href="([^"]*)"/g)].map((m) =>
      m[1]?.replaceAll("&amp;", "&"),
    );
    expect(links.length).toBeGreaterThan(0);
    for (const href of links) {
      const url = new URL(href ?? "", "http://x");
      expect(url.pathname).toBe("/activity");
      expect(url.searchParams.get("month")).toBe("2026-12");
      expect(unplanned.map((t) => t.id)).toContain(
        addressParams(url.search, url.hash).get("tx"),
      );
    }
    expect(bar).toContain(">Opérations<");
  });

  it("a past month still open: Opérations on its bars; a closed one, none (TD-28)", () => {
    const past = draw(
      read({ closes: exampleWorld.closes.slice(0, -1) }, "2026-11"),
    );
    expect(barOf(past, X.lines.courses)).toContain(">Opérations<");
    expect(barOf(past, X.lines.courses)).not.toContain(">Ajouter<");
    expect(barOf(draw(read({}, "2026-11")), X.lines.courses)).not.toContain(
      ">Opérations<",
    );
  });

  it("Modifié après clôture opens what changed, and is said once (TD-15)", () => {
    const [close] = exampleWorld.closes.slice(-1);
    if (!close) throw new Error("no close");
    const [first] = unplanned;
    if (!first) throw new Error("no expense");
    const late = `${TODAY}T10:00:00.000Z`;
    const html = draw(
      read(
        {
          transactions: [
            ...exampleWorld.transactions,
            {
              ...first,
              id: "0000e2e0-0000-4000-8000-000000000001" as typeof first.id,
              amount: 1200,
              date: "2026-11-20" as IsoDate,
              countsFor: null,
              createdAt: late,
              updatedAt: late,
            } as typeof first,
          ],
        },
        "2026-11",
      ),
    );
    const link = html.match(
      /<a[^>]*href="\/activity\?month=2026-11&amp;afterClose=1"[^>]*>(.*?)<\/a>/,
    );
    expect(link?.[1]).toContain("Modifié après clôture : −12");
    expect(html.match(/moins 12 euros/g)).toHaveLength(1);
  });
});

describe("Home without a month to show", () => {
  it("before setup: Commencer, or Reprendre at the step left; no Add", () => {
    const at = (setupStep: string | null) =>
      homeData(
        stateFromWorld({
          ...exampleWorld,
          settings: {
            ...exampleWorld.settings,
            setupDoneAt: null,
            setupStep,
          } as ExampleWorld["settings"],
        }),
        { today: TODAY },
      );
    expect(at("start-day")).toEqual({
      kind: "setup",
      resume: false,
      href: "/setup/start-day",
      today: TODAY,
      rules: [],
    });
    // Left on step 1 (the cross): nothing is saved.
    expect(at(null)).toMatchObject({
      resume: false,
      href: "/setup/start-day",
      rules: [],
    });
    // Step 1 saved: its rule names the month and its dates.
    expect(at("accounts")).toMatchObject({
      resume: true,
      rules: exampleWorld.rules.map((r) => expect.objectContaining(r)),
    });
  });
  it("before setup, as locked (Découverte): one slip on a dry pocket, a link, and no Add", () => {
    const drawn = (resume: boolean) =>
      plain(
        renderToStaticMarkup(
          <HomeBeforeSetup
            data={{
              kind: "setup",
              resume,
              href: "/setup/start-day",
              today: TODAY,
              rules: resume ? exampleWorld.rules : [],
            }}
          />,
        ),
      );
    const html = drawn(false);
    expect(html).toContain("Prépare ton premier mois");
    expect(html).toContain("Quatre étapes, à ton rythme.");
    expect(html).toMatch(
      /<a [^>]*href="\/setup\/start-day"[^>]*>(?:(?!<\/a>).)*Commencer les premiers pas/,
    );
    expect(html).toContain(">Commencer<");
    expect(html).toContain("data-tip");
    expect(html).toContain("obj-front");
    expect(html).toContain('data-figure="dry"');
    expect(html).not.toContain("obj-stroke");
    expect(html).toContain("Reste à dépenser");
    expect(html).toContain("data-no-add");
    // The calendar's month, with no dates until step 1 has said them.
    expect(html).toContain("Décembre");
    expect(html).not.toContain("janv.");
    const again = drawn(true);
    expect(again).toContain(">Reprendre<");
    expect(again).toContain("Reprendre les premiers pas");
    expect(again).toContain("5 déc. → 4 janv.");
    // The full-page empty state it replaces.
    expect(html).not.toContain("size-pocket-outline");
  });
  it("loading: the pocket and five bars, still", () => {
    const html = renderToStaticMarkup(<HomeSkeleton />);
    expect(html).toContain("obj-front");
    expect(html.match(/h-spending-bar/g)).toHaveLength(5);
    expect(html).not.toMatch(/animate|m-/);
  });
  it("failed: the server's sentence and Réessayer", () => {
    const html = plain(renderToStaticMarkup(<HomeFailed onRetry={() => {}} />));
    expect(html).toContain("Pocket ne répond pas. Réessaie dans un moment.");
    expect(html).toContain("Réessayer");
  });
});

describe("what covers a line that is over", () => {
  it("the lines with room as bars, the largest first; one tap takes what is missing", () => {
    const data = read();
    const offer = data.moves[X.lines.sorties];
    if (!offer) throw new Error("Sorties isn't over");
    const view = coverView(offer, data);
    expect(plain(view.title)).toBe("Rattraper 20 €");
    expect(view.target?.name).toBe("Sorties");
    const [first] = view.spending;
    expect(first?.name).toBe("Cadeaux");
    expect(first?.take).toBe(2000);
    expect(first?.level).toBeCloseTo(105 / 150);
    expect(plain(first?.amount ?? "")).toBe("105 €");
    // A line with its own icon shows it on its bar (D14.6).
    const own = {
      ...data,
      lines: data.lines.map((l) =>
        l.id === first?.id ? { ...l, icon: "celebration" } : l,
      ),
    };
    expect(coverView(offer, own).spending[0]?.icon).toBe("celebration");
  });
});

describe("Ajouter au plan", () => {
  it("a line of spending, once, in the month tested; its name is left to give", () => {
    const data = read();
    const now = purchaseLine(data, { amount: 12000, when: "now" });
    expect(now).toMatchObject({
      name: "",
      kind: "spending",
      frequency: "once",
      onceMonth: "2026-12",
      amount: 12000,
    });
    const group = data.lines.find(
      (l) => l.kind === "spending" && l.groupId === now.groupId,
    );
    expect(group).toBeDefined();
    expect(purchaseLine(data, { amount: 12000, when: "next" }).onceMonth).toBe(
      "2027-01",
    );
  });
});
