import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RowAvatarView } from "./row-avatar";
import type { RowAvatar } from "./rows";

const html = (avatar: RowAvatar, size?: "dense" | "row" | "chip") =>
  renderToStaticMarkup(<RowAvatarView avatar={avatar} size={size} />);

describe("RowAvatarView (pocket-components § Avatars)", () => {
  it("a group: its icon on the group's fill", () => {
    const out = html({ kind: "group", color: "abricot", icon: "local_bar" });
    expect(out).toContain("local_bar");
    expect(out).not.toContain("data-emoji");
  });

  it("a named operation on a line: its emoji's Fluent image on the group's fill, in place of the icon", () => {
    const out = html(
      { kind: "group", color: "abricot", icon: "local_bar", emoji: "🛒" },
      "row",
    );
    expect(out).toContain('data-emoji="1f6d2"');
    // Sized like the icon it replaces: 24px in a 40px row avatar.
    expect(out).toContain("width:24px");
    expect(out).not.toContain("local_bar");
    // The group's fill stays: the same classes as without the emoji.
    const plain = html({ kind: "group", color: "abricot", icon: "local_bar" });
    const fill = plain.match(/class="([^"]+)"/)?.[1];
    expect(fill).toBeTruthy();
    expect(
      html({ kind: "group", color: "abricot", icon: "local_bar", emoji: "🛒" }),
    ).toContain(`class="${fill}"`);
  });

  it("with no line: the emoji's image in the dashed circle", () => {
    const out = html({ kind: "unplanned", emoji: "💊" });
    expect(out).toContain("border-dashed");
    expect(out).toContain('data-emoji="1f48a"');
    expect(out).toContain("width:20px");
    expect(out).not.toContain("more_horiz");
  });

  it("an emoji the pack has no image for: the system emoji as text", () => {
    const out = html({ kind: "unplanned", emoji: "🦄" });
    expect(out).not.toContain("data-emoji");
    expect(out).toContain("🦄");
    const onLine = html({
      kind: "group",
      color: "abricot",
      icon: "local_bar",
      emoji: "🦄",
    });
    expect(onLine).toContain("🦄");
    expect(onLine).not.toContain("local_bar");
  });

  it("no emoji: more_horiz in the dashed circle, as before", () => {
    expect(html({ kind: "unplanned" })).toContain("more_horiz");
    expect(html({ kind: "unplanned", emoji: null })).toContain("more_horiz");
  });
});
