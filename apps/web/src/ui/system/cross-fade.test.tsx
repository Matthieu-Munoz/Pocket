import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrossFade } from "./cross-fade";

describe("CrossFade", () => {
  it("is the text alone at rest", () => {
    expect(renderToStaticMarkup(<CrossFade text="30,21 €" />)).toBe("30,21 €");
  });
});
