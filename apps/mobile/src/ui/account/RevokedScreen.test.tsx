// /revoked fades in under a footer that is there at once: TalkBack starts on
// the heading (Page's `focusHeading`), not on the footer's button.
import { expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

const page = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/keys/parts", () => ({
  Page: (p: Record<string, unknown>) => {
    page.props = p;
    return null;
  },
}));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("./SignOutButton", () => ({ SignOutButton: () => null }));

const { RevokedScreen } = await import("./RevokedScreen");

it("gives TalkBack its heading first", () => {
  render(<RevokedScreen />);
  expect(page.props.heading).toBe("Ce téléphone a été retiré de ton Pocket.");
  expect(page.props.focusHeading).toBe(true);
});
