import { KEYS_COPY as C, type IsoDate, shownWord } from "@pocket/shared";
import { pocket } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { KIT_PAGE, kitHtml, printKit } from "./kit";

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
  it("opens Android's print dialog on an A4 page, then counts the words as noted", async () => {
    const order: string[] = [];
    await printKit({
      words: async () => words,
      email: async () => {
        throw new Error("offline");
      },
      today: () => "2026-12-14" as IsoDate,
      print: async (options) => {
        order.push(`print ${options.width}x${options.height}`);
        expect(options.html).toContain("Créé le 14 décembre 2026");
      },
      markNoted: async () => {
        order.push("noted");
      },
    });
    expect(order).toEqual([
      `print ${KIT_PAGE.width}x${KIT_PAGE.height}`,
      "noted",
    ]);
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
