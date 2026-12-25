import { KEYS_COPY as C, type IsoDate, shownWord } from "@pocket/shared";
import { pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { kitHtml, printKit } from "./kit";

const words = [
  "abeille",
  "gratuit",
  "lumiere",
  "cactus",
  "dormir",
  "epine",
  "horloge",
  "lanterne",
  "opaque",
  "riviere",
  "sabot",
  "vortex",
];

describe("the recovery kit's page", () => {
  const html = kitHtml({
    email: "matthieu@gmail.com",
    created: "2026-12-11" as IsoDate,
    words,
  });

  it("holds the kit's lines, word for word from the copy deck", () => {
    for (const line of [C.kitTitle, C.kitAccount, C.kitWords]) {
      expect(html).toContain(line);
    }
    expect(html).toContain("m•••@gmail.com");
    expect(html).not.toContain("matthieu@");
    expect(html).toContain("Créé le 11 décembre 2026");
    expect(html).toContain(C.kitHowTo);
    expect(html).toContain(C.kitCare);
  });

  it("lists the 12 words in order, numbered, as the screen shows them", () => {
    const listed = [
      ...html.matchAll(/<li><span class="n">(\d+)\.<\/span> ([^<]+)<\/li>/g),
    ];
    expect(listed.map((m) => Number(m[1]))).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    expect(listed.map((m) => m[2])).toEqual(words.map((w) => shownWord(w)));
  });

  it("is ink on white whatever the theme, and loads nothing", () => {
    expect(html).toContain(`color: ${pocket.light.ink}`);
    expect(html).toContain(`background: ${pocket.light.object}`);
    expect(html).not.toMatch(/https?:|src=/);
  });

  it("offline, the address stays blank rather than wrong", () => {
    const blank = kitHtml({
      email: null,
      created: "2026-12-11" as IsoDate,
      words,
    });
    expect(blank).toContain("<dd></dd>");
  });
});

describe("printing the kit", () => {
  // Android's print dialog starts on the phone's default paper (Letter on
  // an en-US phone) unless the job asks for one: the kit asks for A4, and
  // the job's name is the kit's title (the PDF's name when saved).
  it("opens Android's print dialog on A4 whatever the phone's paper, then counts the words as noted", async () => {
    const order: string[] = [];
    await printKit({
      words: async () => words,
      email: async () => {
        throw new Error("offline");
      },
      today: () => "2026-12-14" as IsoDate,
      print: async (page) => {
        order.push(`print ${page.paper} ${page.jobName}`);
        expect(page.html).toContain("Créé le 14 décembre 2026");
      },
      markNoted: async () => {
        order.push("noted");
      },
    });
    expect(order).toEqual([`print A4 ${C.kitTitle}`, "noted"]);
  });

  it("new words that will replace the ones in use: printed, and nothing is noted", async () => {
    const printed: string[] = [];
    await printKit({
      words: async () => words,
      email: async () => "a@b.fr",
      today: () => "2026-12-14" as IsoDate,
      print: async (page) => void printed.push(page.jobName),
      markNoted: null,
    });
    expect(printed).toEqual([C.kitTitle]);
  });

  it("the paper says nothing of other words: once noted, these are the ones", async () => {
    const pages: string[] = [];
    for (const markNoted of [null, async () => {}])
      await printKit({
        words: async () => words,
        email: async () => "a@b.fr",
        today: () => "2026-12-14" as IsoDate,
        print: async (page) => void pages.push(page.html),
        markNoted,
      });
    expect(pages[0]).toBe(pages[1]);
    expect(pages[0]).not.toMatch(/remplac|anciens|nouveaux/);
  });

  it("a print that fails leaves the words not noted", async () => {
    let noted = false;
    await expect(
      printKit({
        words: async () => words,
        email: async () => "a@b.fr",
        today: () => "2026-12-14" as IsoDate,
        print: async () => {
          throw new Error("no print service");
        },
        markNoted: async () => {
          noted = true;
        },
      }),
    ).rejects.toThrow();
    expect(noted).toBe(false);
  });
});
