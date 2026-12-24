// What stands under a field: one message cross-fades to the next.
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const fades = vi.hoisted(() => [] as unknown[]);
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("./useReducedMotion", () => ({ useReducedMotion: () => false }));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./CrossFade", () => ({
  CrossFade: (p: { value: unknown; children: React.ReactNode }) => {
    fades.push(p.value);
    return p.children;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { FieldFrame } = await import("./FieldFrame");

it("cross-fades whenever the line under it says something else, an error to an error too", () => {
  const under = (props: { errorText?: string; supportingText?: string }) => {
    fades.length = 0;
    const tree = render(
      <FieldFrame
        label="Montant"
        focused={false}
        error={Boolean(props.errorText)}
        disabled={false}
        {...props}
      >
        {() => null}
      </FieldFrame>,
    );
    const said = props.errorText ?? props.supportingText ?? "";
    expect(tree.text(said)).toBeDefined();
    return fades.at(-1);
  };
  const values = [
    under({ supportingText: "Chaque mois" }),
    under({ errorText: "Indique un montant" }),
    under({ errorText: "Le montant est trop grand" }),
  ];
  expect(new Set(values).size).toBe(3);
  expect(under({ errorText: "Indique un montant" })).toBe(values[1]);
});
