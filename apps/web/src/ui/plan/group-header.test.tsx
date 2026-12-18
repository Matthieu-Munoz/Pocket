import type { Cents, Group } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroupHeader, groupLabel } from "./group-header";

const group = exampleWorld.groups[0] as Group;
const html = renderToStaticMarkup(
  <GroupHeader
    id="g"
    group={group}
    lines={2}
    total={84800 as Cents}
    expanded
    onToggle={() => {}}
  />,
);

describe("groupLabel", () => {
  // RW8: the shared plural, 0 and 1 singular.
  it("counts 0, 1 and 2 lines", () => {
    const say = (n: number) =>
      groupLabel(group, n, 0 as Cents).replace(/[\u00a0\u202f]/g, " ");
    expect(say(0)).toContain(", 0 ligne,");
    expect(say(1)).toContain(", 1 ligne,");
    expect(say(2)).toContain(", 2 lignes,");
  });
});

describe("GroupHeader", () => {
  it("names its toggle from content: the spoken sentence, the seen parts hidden (WCAG 2.5.3)", () => {
    expect(html).not.toContain("aria-label=");
    expect(html.replace(/[  ]/g, " ")).toContain(
      `<span class="sr-only">${group.name}, 2 lignes, 848 euros prévus.</span>`,
    );
    expect(html).toMatch(/<span aria-hidden="true" class="contents">/);
  });

  // The shared total row (audit X1, X2, P3): the amount last and heavier,
  // the chevron before the icon, the menu before the amount.
  it("ends on its total, amount.body at weight 600, no control after it", () => {
    const menu = renderToStaticMarkup(
      <GroupHeader
        id="g"
        group={group}
        lines={2}
        total={84800 as Cents}
        expanded
        onToggle={() => {}}
        menu={[{ label: "Modifier le groupe" }]}
      />,
    );
    expect(menu).toMatch(
      /text-amount-body font-semibold[^"]*num-pencil[^>]*>848.€</,
    );
    const at = (s: string) => menu.indexOf(s);
    expect(at("expand_more")).toBeLessThan(at(group.icon));
    expect(at("more_vert")).toBeGreaterThan(at("expand_more"));
    expect(at("more_vert")).toBeLessThan(at("text-amount-body"));
  });

  it("is a sticky h3 under its band (h2), on its container's surface", () => {
    expect(html).toContain('<h3 id="g"');
    expect(html).toContain("sticky");
    expect(html).toContain("bg-surface-container-low");
  });
});
