import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { IconPicker } from "./icon-picker";

const radios = (html: string) =>
  [...html.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0]);

describe("IconPicker", () => {
  it("a group's picker: the curated icons only", () => {
    const html = renderToStaticMarkup(
      <IconPicker legend="Icône" value="cottage" onChange={() => {}} />,
    );
    expect(html).not.toContain("Celle du groupe");
    expect(radios(html).find((r) => r.includes("checked"))).toContain(
      'value="cottage"',
    );
  });

  it("a line's picker (D14.6): _Celle du groupe_ first, chosen while the line has none", () => {
    const html = renderToStaticMarkup(
      <IconPicker
        legend="Icône"
        value={null}
        inherit={{ icon: "cottage", label: "Celle du groupe" }}
        onChange={() => {}}
        onInherit={() => {}}
      />,
    );
    const [first, ...rest] = radios(html);
    expect(first).toContain('aria-label="Celle du groupe, Maison"');
    expect(first).toContain("checked");
    expect(rest.some((r) => r.includes("checked"))).toBe(false);
    // Its own icon chosen: the group's cell is no longer.
    const own = renderToStaticMarkup(
      <IconPicker
        legend="Icône"
        value="bolt"
        inherit={{ icon: "cottage", label: "Celle du groupe" }}
        onChange={() => {}}
        onInherit={() => {}}
      />,
    );
    expect(radios(own)[0]).not.toContain("checked");
    expect(radios(own).find((r) => r.includes("checked"))).toContain(
      'value="bolt"',
    );
  });
});
