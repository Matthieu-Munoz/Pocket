// The objects' own type scale and figure cuts (03-typography § Object type
// scale, RC4): sizes from the tokens, the weight in the static instance.
import { objectType, type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { FONT_FILES } from "../fonts";
import {
  figureFont,
  objectPencilStyle,
  objectSize,
  objectTextStyle,
  pocketFigureStyle,
  textCut,
} from "./object-type";

describe("objectTextStyle", () => {
  it.each(Object.keys(objectType) as (keyof typeof objectType)[])(
    "sets %s at its token's size, line and weight",
    (role) => {
      const t = objectType[role];
      const s = objectTextStyle(role);
      expect(s).toMatchObject({
        fontSize: t.fontSize,
        lineHeight: t.lineHeight,
        letterSpacing: t.letterSpacing,
      });
      expect(FONT_FILES).toContain(s.fontFamily);
      expect(s.fontFamily).toBe(
        {
          400: "PocketText-Regular",
          500: "PocketText-Medium",
          550: "PocketText-Strong",
          600: "PocketText-SemiBold",
        }[t.fontWeight],
      );
    },
  );

  it("keeps the size in pencil, slanted", () => {
    expect(objectPencilStyle("captionLoose")).toMatchObject({
      fontFamily: "PocketText-Pencil",
      fontSize: 13,
      lineHeight: 17,
    });
  });
});

describe("the figure cuts", () => {
  it("keeps a planned figure's weight (wdth 110, ROND 100)", () => {
    expect(figureFont("real", "whole")).toBe("PocketHero-SemiBold");
    expect(figureFont("planned", "whole")).toBe("PocketHero-Pencil");
    expect(figureFont("real", "cents")).toBe("PocketHero-Medium");
    expect(figureFont("planned", "cents")).toBe("PocketHero-PencilMedium");
  });

  it("sets the pocket figure at amount.pocketFigure", () => {
    const f = type.amount.pocketFigure;
    expect(pocketFigureStyle("planned", "whole")).toEqual({
      fontFamily: "PocketHero-Pencil",
      fontSize: f.fontSize,
      lineHeight: f.lineHeight,
      letterSpacing: f.letterSpacing,
    });
    expect(pocketFigureStyle("real", "cents")).toMatchObject({
      fontFamily: "PocketHero-Medium",
      fontSize: type.amount.pocketFigureCents.fontSize,
    });
  });
});

it("gives a role's size alone, and a cut by weight", () => {
  expect(objectSize("label")).toEqual({ fontSize: 15, lineHeight: 20 });
  expect(textCut(550)).toBe("PocketText-Strong");
  expect(textCut(400)).toBe("PocketText-Regular");
});
