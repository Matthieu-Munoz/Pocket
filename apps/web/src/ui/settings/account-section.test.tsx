import type { Id, User } from "@pocket/shared";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ replace: () => {}, refresh: () => {} }),
}));

const { AccountView } = await import("./account-actions");
const { DeleteAccountDialog, DeleteLocalDataDialog } = await import(
  "./delete-account-dialog"
);
const mode = vi.hoisted(() => ({ me: null as object | null }));
vi.mock("@/sync-mode/gate", () => ({ useSyncMode: () => mode }));
const asked = vi.hoisted(() => ({
  words: false as false | "unnoted" | "unchanged" | "unsure",
}));
vi.mock("@/keys/use-phrase", () => ({
  useUnnotedWords: () => asked.words,
  readWordsAsk: async () => asked.words,
}));
const { SignOutDialog, signOutUnsent } = await import("./sign-out-dialog");

const { SnackbarProvider } = await import("@/ui/system/snackbar");
const { LocalStoreProvider } = await import("@/local/react");
const inApp = (node: ReactNode) =>
  renderToStaticMarkup(<SnackbarProvider>{node}</SnackbarProvider>);

const user: User = {
  id: "01938a6e-7c1a-7d3e-9f00-1234567890ab" as Id,
  name: "Matthieu",
  email: "owner@example.fr",
  pictureUrl: "https://lh3.googleusercontent.com/a/photo",
};
const noop = () => {};

describe("AccountView (settings.md § Compte Google)", () => {
  const html = renderToStaticMarkup(
    <AccountView user={user} onAction={noop} />,
  );

  it("shows the picture, the name and the address", () => {
    expect(html).toContain('src="https://lh3.googleusercontent.com/a/photo"');
    expect(html).toContain('referrerPolicy="no-referrer"');
    expect(html).toContain("Matthieu");
    expect(html).toContain("owner@example.fr");
  });

  it("offers the three actions, each with its icon, offline-disabled", () => {
    for (const [label, icon] of [
      ["Se déconnecter", "logout"],
      ["Se déconnecter partout", "devices"],
      ["Supprimer mon compte", "person_remove"],
    ]) {
      expect(html).toContain(`>${label}<`);
      expect(html).toContain(`>${icon}</span>`);
    }
    expect(html.match(/data-writes="true"/g)).toHaveLength(3);
  });

  it("draws the initial when there is no picture, and keeps its space while loading", () => {
    const bare = renderToStaticMarkup(
      <AccountView user={{ ...user, pictureUrl: null }} onAction={noop} />,
    );
    expect(bare).not.toContain("<img");
    expect(bare).toContain(">M<");
    const loading = renderToStaticMarkup(
      <AccountView user={null} onAction={noop} />,
    );
    expect(loading).toContain('aria-busy="true"');
  });
});

describe("SignOutDialog (09-content § Confirmation dialogs: Sign out, sync on)", () => {
  it.each([
    [
      "unchanged",
      "Tes nouveaux mots n’ont pas encore remplacé les anciens. Garde les deux.",
    ],
    [
      "unsure",
      "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.",
    ],
  ] as const)(
    "new words noted but not surely in place (%s): says which to keep, and asks for SUPPRIMER",
    (words, said) => {
      asked.words = words;
      const html = inApp(
        <SignOutDialog open everywhere={false} onClose={noop} />,
      );
      asked.words = false;
      expect(html).toContain(said);
      expect(html).toContain("SUPPRIMER");
      expect(html).not.toContain("ne sont pas encore notés");
    },
  );

  it("says the budget leaves this device, Annuler first", () => {
    const html = inApp(
      <SignOutDialog open everywhere={false} unsent={0} onClose={noop} />,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("Se déconnecter");
    // No list of the devices here: only what is true either way.
    expect(html).toContain(
      "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur.</p>",
    );
    expect(html.indexOf("Annuler")).toBeLessThan(
      html.lastIndexOf("Se déconnecter"),
    );
    expect(html).not.toContain("text-error");
  });

  it("names the other devices only when the server lists one", () => {
    const said = (devices: { id: string; revokedAt: string | null }[]) => {
      mode.me = { deviceId: "here", devices };
      const html = inApp(
        <SignOutDialog open everywhere={false} onClose={noop} />,
      );
      mode.me = null;
      return html.includes("sur le serveur et sur tes autres appareils.");
    };
    const here = { id: "here", revokedAt: null };
    expect(said([here])).toBe(false);
    expect(
      said([here, { id: "old", revokedAt: "2026-12-01T10:00:00.000Z" }]),
    ).toBe(false);
    expect(said([here, { id: "phone", revokedAt: null }])).toBe(true);
  });

  it("warns about unsent changes, the button then in the error color", () => {
    const html = inApp(
      <SignOutDialog open everywhere unsent={3} onClose={noop} />,
    );
    expect(html).toContain("3 modifications ne sont pas encore envoyées.");
    expect(html).toContain("text-error");
  });

  it("with unsent changes, asks for SUPPRIMER typed before signing out (Review Focus 4)", () => {
    const signOut = (unsent: number) => {
      const html = inApp(
        <SignOutDialog
          open
          everywhere={false}
          unsent={unsent}
          onClose={noop}
        />,
      );
      return {
        html,
        submit: html.match(/<button type="submit"[^>]*>/)?.[0] ?? "",
      };
    };
    const waiting = signOut(1);
    expect(waiting.html).toContain("Écris SUPPRIMER pour confirmer");
    expect(waiting.submit).toContain('disabled=""');
    const none = signOut(0);
    expect(none.html).not.toContain("Écris SUPPRIMER pour confirmer");
    expect(none.submit).not.toContain('disabled=""');
  });

  it("waits while the session's Pocket isn't known here: no count holds yet (design §8.5)", () => {
    const submit = (pocketId: Id | null, deviceId: Id | null) =>
      inApp(
        <LocalStoreProvider pocketId={pocketId} deviceId={deviceId}>
          <SignOutDialog open everywhere={false} onClose={noop} />
        </LocalStoreProvider>,
      ).match(/<button type="submit"[^>]*>/)?.[0] ?? "";
    // Before the gate hands the Pocket, and before its tab starts.
    for (const waiting of [submit(null, null), submit(user.id, user.id)]) {
      expect(waiting).toContain('disabled=""');
      expect(waiting).toContain('aria-busy="true"');
    }
    // A session without a device starts no tab: the count is the browser's.
    expect(submit(user.id, null)).not.toContain('disabled=""');
  });
});

describe("DeleteAccountDialog (09-content § Account: typed confirmation)", () => {
  it("asks for SUPPRIMER, Supprimer disabled until it matches", () => {
    const html = inApp(<DeleteAccountDialog open onClose={noop} />);
    expect(html).toContain("Supprimer ton compte");
    expect(html).toContain(
      "Ton compte et la copie chiffrée de ton budget seront supprimés dans 30 jours. Reconnecte-toi avant pour annuler.",
    );
    expect(html).toContain("Écris SUPPRIMER pour confirmer");
    const submit = html.match(/<button type="submit"[^>]*>/)?.[0] ?? "";
    expect(submit).toContain("text-error");
    expect(submit).toContain('disabled=""');
  });
});

describe("DeleteLocalDataDialog (09-content § Confirmation dialogs: after asking to delete the account)", () => {
  it("asks whether this device's data goes too, Garder focused, Supprimer in the error color", () => {
    const html = inApp(
      <DeleteLocalDataDialog open onKeep={noop} onDelete={async () => {}} />,
    );
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain("Supprimer aussi les données de ce navigateur ?");
    const keep = html.match(/<button[^>]*autofocus[^>]*>[\s\S]*?Garder/i)?.[0];
    expect(keep).toBeDefined();
    expect(html.indexOf("Garder")).toBeLessThan(html.lastIndexOf("Supprimer"));
    const buttons = html.match(/<button[^>]*>/g) ?? [];
    expect(buttons.some((b) => b.includes("text-error"))).toBe(true);
  });
});

describe("signOutUnsent: the dialog's count (review nit: the leader's, no IndexedDB read of its own)", () => {
  it("the store's live count when there is a store, or a refusal's count read since, whichever is more", () => {
    expect(signOutUnsent(2, 0)).toBe(2);
    expect(signOutUnsent(0, 0)).toBe(0);
    expect(signOutUnsent(1, 3)).toBe(3);
  });
  it("no store in this tab: the count read when the dialog opened", () => {
    expect(signOutUnsent(null, 4)).toBe(4);
  });
});
