import { readFileSync } from "node:fs";
import { type TypeRole, type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import appJson from "../../app.json";
import { amountTextStyle, FONT_FILES, textStyle } from "./fonts";

const ROLES = Object.keys(type).filter((k) => k !== "amount") as TypeRole[];

const embedded = (
  appJson.expo.plugins.find(
    (p) => Array.isArray(p) && p[0] === "expo-font",
  ) as [string, { fonts: string[] }]
)[1].fonts.map((path) => path.replace(/^.*\/(.+)\.ttf$/, "$1"));

describe("FONT_FILES", () => {
  it("names exactly the static instances the expo-font plugin embeds", () => {
    expect([...FONT_FILES].sort()).toEqual([...embedded].sort());
  });
});

describe("Home's hero in a future month", () => {
  it("has its own wide, round and slanted instance: Android can't slant a static font", () => {
    expect(FONT_FILES).toContain("PocketHero-Pencil");
    const file = readFileSync(
      new URL("../../assets/fonts/PocketHero-Pencil.ttf", import.meta.url),
    );
    // A TrueType file: sfnt version 1.0.
    expect(file.readUInt32BE(0)).toBe(0x00010000);
  });
});

describe("textStyle", () => {
  it("gives body roles the regular text instance and the token metrics", () => {
    expect(textStyle("bodyLarge")).toEqual({
      fontFamily: "PocketText-Regular",
      fontSize: 16,
      lineHeight: 24,
      letterSpacing: 0,
    });
  });

  it("picks the instance by the role's weight", () => {
    expect(textStyle("labelLarge").fontFamily).toBe("PocketText-Medium");
    expect(textStyle("titleMedium").fontFamily).toBe("PocketText-SemiBold");
    expect(textStyle("headlineSmall").fontFamily).toBe("PocketDisplay-Round");
    expect(textStyle("displayLarge").fontFamily).toBe("PocketDisplay-Round");
  });

  it.each(ROLES)("%s uses an embedded font", (role) => {
    expect(embedded).toContain(textStyle(role).fontFamily);
  });
});

describe("amountTextStyle", () => {
  it("uses tabular figures for every amount", () => {
    expect(amountTextStyle("body", "real").fontVariant).toEqual([
      "tabular-nums",
    ]);
    expect(amountTextStyle("display", "planned").fontVariant).toEqual([
      "tabular-nums",
    ]);
  });

  it("draws real amounts in ink instances", () => {
    expect(amountTextStyle("body", "real").fontFamily).toBe("PocketNum-Medium");
    expect(amountTextStyle("small", "real").fontFamily).toBe(
      "PocketNum-Medium",
    );
    expect(amountTextStyle("title", "real").fontFamily).toBe(
      "PocketNum-SemiBold",
    );
    expect(amountTextStyle("display", "real").fontFamily).toBe(
      "PocketNum-SemiBold",
    );
  });

  it("draws planned amounts in pencil instances", () => {
    expect(amountTextStyle("caption", "planned").fontFamily).toBe(
      "PocketNum-Pencil",
    );
    expect(amountTextStyle("title", "planned").fontFamily).toBe(
      "PocketNum-PencilLarge",
    );
  });

  it("a total is weight 600, pencil's −50 as ever: the large cuts at the body size (X1)", () => {
    expect(amountTextStyle("body", "real", true)).toMatchObject({
      fontFamily: "PocketNum-SemiBold",
      fontSize: amountTextStyle("body", "real").fontSize,
    });
    expect(amountTextStyle("body", "planned", true)).toMatchObject({
      fontFamily: "PocketNum-PencilLarge",
      fontSize: amountTextStyle("body", "planned").fontSize,
    });
  });

  it("draws the objects' amounts at weight 600, in pencil too", () => {
    for (const style of [
      "path",
      "opened",
      "level",
      "pace",
      "account",
      "ticket",
      "pot",
    ] as const) {
      expect(amountTextStyle(style, "real").fontFamily, style).toBe(
        "PocketNum-SemiBold",
      );
      expect(amountTextStyle(style, "planned").fontFamily, style).toBe(
        "PocketNum-PencilSemiBold",
      );
    }
    expect(amountTextStyle("pace", "real")).toMatchObject({
      fontSize: 23,
      lineHeight: 28,
    });
  });

  it("keeps the style's size and line height", () => {
    const style = amountTextStyle("title", "real");
    expect(style.fontSize).toBe(22);
    expect(style.lineHeight).toBe(28);
  });
});
