// The locks' "nothing here" (RC13, activite/act.css:19 and
// abonnements/rap.css:17, `.nil`): a centred body sentence in pencil, 14 dp
// above one button, padded 56/16, no pocket.
import { size, space } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/PocketShape", () => ({ PocketShape: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));

const { EmptyState } = await import("./EmptyState");
const { textStyle } = await import("../fonts");
const { themeFor } = await import("../theme-map");
const { View } = await import("@/test/native-host");

describe("EmptyState, lock variant", () => {
  it("is the lock's .nil: centred pencil sentence, gap 14, padding 56/16, no pocket", () => {
    const tree = render(
      <EmptyState
        variant="lock"
        title="Rien ce mois-ci pour l’instant"
        action={<View testID="the-button" />}
      />,
    );
    const sentence = tree.text("Rien ce mois-ci pour l’instant");
    expect(sentence.style).toMatchObject({
      ...textStyle("bodyLarge"),
      color: themeFor("light").pocket.pencil,
      textAlign: "center",
    });
    const box = tree.nodes.find((n) => n.props.testID === "empty-lock");
    expect(box?.style).toMatchObject({
      alignItems: "center",
      gap: size.emptyStateLockGap,
      paddingVertical: size.emptyStateLockPaddingBlock,
      paddingHorizontal: space[4],
    });
    expect(tree.nodes.some((n) => n.props.testID === "the-button")).toBe(true);
    expect(tree.nodes.some((n) => n.props.accessibilityRole === "header")).toBe(
      false,
    );
  });
  it("centres its action, even a button that hugs its start (RA-05)", () => {
    const tree = render(
      <EmptyState
        variant="lock"
        title="Aucun abonnement pour l’instant"
        action={<View testID="the-button" />}
      />,
    );
    const holder = tree.nodes.find(
      (n) => n.props.testID === "empty-lock-action",
    );
    expect(holder?.style).toMatchObject({ alignSelf: "center" });
    expect(tree.nodes.some((n) => n.props.testID === "the-button")).toBe(true);
  });
});
