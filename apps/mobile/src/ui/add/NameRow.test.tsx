// The name row (add.md § Name and emoji): the emoji button is the row's
// dashed avatar, spoken _Choisir un émoji_ or _Changer l’émoji_; the field
// _Nom_ takes 60 characters, sentence case, _Terminé_ as its IME action.
import { size } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../activity/ActivityAvatar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    ActivityAvatar: ({ avatar }: { avatar: unknown }) => (
      <View testID="avatar" avatar={avatar} />
    ),
  };
});
vi.mock("../system/TextField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    TextField: (props: Record<string, unknown>) => (
      <View testID="field" {...props} />
    ),
  };
});

const { NameRow } = await import("./NameRow");

const row = (emoji: string | null) =>
  render(
    <NameRow
      name="Pharmacie"
      emoji={emoji}
      onName={() => {}}
      onEmoji={() => {}}
    />,
  );

describe("NameRow", () => {
  it("the emoji button: the dashed avatar, a 48dp target, named by its state", () => {
    const none = row(null);
    const button = none.nodes.find(
      (n) => n.props.accessibilityRole === "button",
    );
    expect(button?.props.accessibilityLabel).toBe("Choisir un émoji");
    expect(button?.style.width).toBe(size.touchTarget);
    expect(button?.style.height).toBe(size.touchTarget);
    const avatar = none.nodes.find((n) => n.props.testID === "avatar");
    expect(avatar?.props.avatar).toEqual({ kind: "unplanned", emoji: null });

    const chosen = row("💊");
    expect(
      chosen.nodes.find((n) => n.props.accessibilityRole === "button")?.props
        .accessibilityLabel,
    ).toBe("Changer l’émoji");
    expect(
      chosen.nodes.find((n) => n.props.testID === "avatar")?.props.avatar,
    ).toEqual({ kind: "unplanned", emoji: "💊" });
  });

  it("the field Nom: placeholder, 60 characters, sentences, Terminé", () => {
    const field = row(null).nodes.find((n) => n.props.testID === "field");
    expect(field?.props).toMatchObject({
      label: "Nom",
      value: "Pharmacie",
      placeholder: "Ajouter un nom",
      maxLength: 60,
      returnKeyType: "done",
      inputProps: { autoCapitalize: "sentences" },
    });
    // Terminé closes the keyboard and saves nothing: no submit handler.
    expect(field?.props.onSubmit).toBeUndefined();
  });
});
