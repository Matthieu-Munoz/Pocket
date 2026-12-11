import type { Cents, Group } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroupHeader } from "./group-header";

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

describe("GroupHeader", () => {
  it("names its toggle from content: the spoken sentence, the seen parts hidden (WCAG 2.5.3)", () => {
    expect(html).not.toContain("aria-label=");
    expect(html.replace(/[  ]/g, " ")).toContain(
      `<span class="sr-only">${group.name}, 2 lignes, 848 euros prévus.</span>`,
    );
    expect(html).toMatch(/<span aria-hidden="true" class="contents">/);
  });

  it("is a sticky h3 under its band (h2), on its container's surface", () => {
    expect(html).toContain('<h3 id="g"');
    expect(html).toContain("sticky");
    expect(html).toContain("bg-surface-container-low");
  });
});
