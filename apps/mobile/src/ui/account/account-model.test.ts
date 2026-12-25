// The sign-in screen's note and the account section's wording (09-content §
// Sign-in, § Account: signing out and deleting, § Confirmation dialogs).
import { ApiError, type Id, type User } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { CleanupAfterWipeError } from "@/data/local-store/cleanup-error";
import { NeedWordsError } from "@/safety/backup-save";
import {
  accountRows,
  fileActionNote,
  forgetDialog,
  lockedSignOutDialog,
  removalNote,
  sessionBannerFor,
  signInNote,
  signInWhileBusy,
  signOutDialog,
} from "./account-model";

const NNBSP = " ";
const USER: User = {
  id: "00000000-0000-4000-8000-000000000001" as Id,
  name: "Matthieu",
  email: "owner@example.test",
  pictureUrl: null,
};

describe("The sign-in screen's note", () => {
  it("is empty by default", () => {
    expect(signInNote(null, { status: "signedOut" })).toBeNull();
  });

  it("says why the screen is back when the session expired", () => {
    expect(signInNote(null, { status: "expired", user: USER })).toBe(
      "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
    );
  });

  it("says a cancel, Google down, and the server's refusals", () => {
    const out = { status: "signedOut" } as const;
    expect(signInNote({ ok: false, reason: "cancelled" }, out)).toBe(
      "Connexion annulée.",
    );
    expect(signInNote({ ok: false, reason: "google" }, out)).toBe(
      "Google ne répond pas. Réessaie dans un instant.",
    );
    expect(signInNote({ ok: false, reason: "noAccount" }, out)).toBe(
      "Aucun compte Google sur ce téléphone. Ajoute-en un dans les réglages d’Android, puis réessaie.",
    );
    const server = (error: ApiError) =>
      signInNote({ ok: false, reason: "server", error }, out);
    expect(server(new ApiError(403, "not_allowed", "x"))).toBe(
      "Pocket n’accepte pas encore de nouveaux comptes.",
    );
    expect(server(new ApiError(403, "account_closed", "x"))).toBe(
      "Ce compte est suspendu ou en cours de suppression.",
    );
    expect(server(new ApiError(403, "full", "x"))).toBe(
      "Pocket est complet pour le moment. Réessaie plus tard.",
    );
    expect(
      server(
        new ApiError(429, "rate_limited", "x", { retryAfterSeconds: 300 }),
      ),
    ).toBe("Trop d’essais. Réessaie dans 5 minutes.");
    expect(
      server(
        new ApiError(
          0,
          "network",
          "Pocket ne répond pas. Réessaie dans un moment.",
        ),
      ),
    ).toBe("Pocket ne répond pas. Réessaie dans un moment.");
  });

  it("refuses another Google account while this phone holds a budget", () => {
    expect(
      signInNote(
        { ok: false, reason: "otherAccount" },
        { status: "expired", user: USER },
      ),
    ).toMatch(/autre compte Google/);
  });

  it("clears once signed in", () => {
    expect(
      signInNote(
        { ok: true, user: USER, deletionCancelled: false },
        { status: "signedIn", user: USER },
      ),
    ).toBeNull();
  });
});

describe("Home's session banner", () => {
  it("shows when the session expired with sync on", () => {
    expect(
      sessionBannerFor({ status: "expired", user: USER }, { syncOn: true }),
    ).toEqual({
      icon: "login",
      headline: "Reconnecte-toi pour synchroniser",
      action: "Se reconnecter",
    });
  });

  it("doesn't show signed in, or with sync off (nothing to send)", () => {
    expect(
      sessionBannerFor({ status: "signedIn", user: USER }, { syncOn: true }),
    ).toBeNull();
    expect(
      sessionBannerFor({ status: "expired", user: USER }, { syncOn: false }),
    ).toBeNull();
  });
});

describe("_Se déconnecter_'s dialog", () => {
  it("with sync on and everything sent", () => {
    expect(
      signOutDialog({
        kind: "cloud",
        unsent: 0,
        canExport: true,
        others: true,
      }),
    ).toEqual({
      title: `Se déconnecter${NNBSP}?`,
      body: [
        "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils.",
      ],
      confirm: "Se déconnecter",
      confirmIsError: false,
      typed: false,
      backup: null,
      exportData: null,
      showWords: null,
    });
  });

  it("the only device the server lists, or the list not known: no other device is promised", () => {
    const plan = { kind: "cloud", unsent: 0, canExport: true } as const;
    expect(signOutDialog({ ...plan, others: false }).body).toEqual([
      "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur.",
    ]);
    expect(signOutDialog(plan).body).toEqual(
      signOutDialog({ ...plan, others: false }).body,
    );
  });

  it("with rows kept aside under an older key: counted, SUPPRIMER typed", () => {
    const plan = { kind: "cloud", unsent: 0, canExport: true } as const;
    expect(signOutDialog({ ...plan, aside: 3 })).toMatchObject({
      body: [
        expect.any(String),
        "3 éléments gardés de côté n’existent plus qu’ici. Ils seront effacés avec le reste.",
      ],
      typed: true,
      confirmIsError: true,
    });
    expect(forgetDialog({ ...plan, aside: 1 })).toMatchObject({
      body: [
        "1 élément gardé de côté n’existe plus qu’ici. Il sera effacé avec le reste.",
      ],
      typed: true,
    });
  });

  it("on a phone that isn't the home with sync off: the budget is kept on the home, not the server", () => {
    expect(
      signOutDialog({
        kind: "cloud",
        unsent: 0,
        canExport: true,
        keptOn: "Pixel 8",
      }).body,
    ).toEqual([
      "Ton budget sera effacé de cet appareil. Il reste sur Pixel 8.",
    ]);
  });

  it("with unsent changes: listed, the plain export offered, SUPPRIMER typed", () => {
    const dialog = signOutDialog({ kind: "cloud", unsent: 3, canExport: true });
    expect(dialog.body[1]).toBe(
      "3 modifications ne sont pas encore envoyées. Attends d’être en ligne pour les envoyer, sinon elles seront effacées avec le reste.",
    );
    expect(dialog.confirmIsError).toBe(true);
    expect(dialog.typed).toBe(true);
    expect(dialog.exportData).toBe("Exporter mes données");
    expect(
      signOutDialog({ kind: "cloud", unsent: 1, canExport: false }),
    ).toMatchObject({
      body: [
        expect.any(String),
        "1 modification n’est pas encore envoyée. Attends d’être en ligne pour l’envoyer, sinon elle sera effacée avec le reste.",
      ],
      typed: true,
      exportData: null,
      showWords: null,
    });
  });

  it("with 12 words nobody noted: they can be noted from there, else SUPPRIMER typed", () => {
    expect(
      signOutDialog({ kind: "cloud", unsent: 0, canExport: true, words: true }),
    ).toMatchObject({
      body: [
        expect.any(String),
        "Tes 12 mots ne sont pas encore notés. Sans eux ni un autre appareil, ton budget ne pourra plus être ouvert.",
      ],
      typed: true,
      confirmIsError: true,
      exportData: null,
      showWords: "Voir mes mots",
    });
  });

  it("on the data home with sync off: backup first, then SUPPRIMER", () => {
    expect(signOutDialog({ kind: "dataHome", canBackUp: true })).toEqual({
      title: `Se déconnecter et effacer ton budget${NNBSP}?`,
      body: [
        "Ce téléphone en est la seule copie. Enregistre d’abord une sauvegarde chiffrée.",
      ],
      confirm: "Se déconnecter",
      confirmIsError: true,
      typed: true,
      backup: "Enregistrer une sauvegarde",
      exportData: null,
      showWords: null,
    });
    expect(signOutDialog({ kind: "dataHome", canBackUp: false })).toMatchObject(
      {
        // No backup to save first when none can be made.
        body: ["Ce téléphone en est la seule copie."],
        typed: true,
        backup: null,
      },
    );
    // Changes in a copy set aside: no backup has them.
    expect(
      signOutDialog({ kind: "dataHome", canBackUp: true, aside: 2 }).body[1],
    ).toBe(
      "2 modifications n’ont pas été envoyées. Elles seront effacées avec le reste.",
    );
  });

  it.each([
    [
      "unchanged",
      "Tes nouveaux mots n’ont pas remplacé les anciens. Garde les anciens\u00a0: eux seuls ouvrent ton budget.",
    ],
    [
      "unsure",
      "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.",
    ],
  ] as const)(
    "with new words not surely in place (%s): which to keep, SUPPRIMER typed",
    (waits, line) => {
      const plan = {
        kind: "cloud",
        unsent: 0,
        canExport: true,
        waits,
      } as const;
      for (const dialog of [signOutDialog(plan), forgetDialog(plan)]) {
        expect(dialog.typed).toBe(true);
        expect(dialog.body).toContain(line);
      }
    },
  );
});

describe("The account section's rows", () => {
  it("all act when signed in and online", () => {
    expect(
      accountRows({ status: "signedIn", user: USER }, { online: true }),
    ).toEqual({
      signOut: { disabled: false },
      everywhere: { disabled: false },
      remove: { disabled: false },
    });
  });

  it("signing out works offline and expired; the server's actions wait", () => {
    for (const [state, online] of [
      [{ status: "signedIn", user: USER }, false],
      [{ status: "expired", user: USER }, true],
    ] as const) {
      expect(accountRows(state, { online })).toEqual({
        signOut: { disabled: false },
        everywhere: { disabled: true },
        remove: { disabled: true },
      });
    }
  });
});

describe("Signing in keeps the button usable", () => {
  it("turns busy off after the sign-in, and after a throw too", async () => {
    const busy: boolean[] = [];
    const ok = { ok: true as const, user: USER, deletionCancelled: false };
    expect(
      await signInWhileBusy(
        (b) => busy.push(b),
        async () => ok,
      ),
    ).toBe(ok);
    expect(busy).toEqual([true, false]);

    busy.length = 0;
    const thrown = await signInWhileBusy(
      (b) => busy.push(b),
      async () => {
        throw new Error("keystore");
      },
    );
    expect(busy).toEqual([true, false]);
    expect(thrown).toMatchObject({ ok: false, reason: "server" });
    if (!thrown.ok && thrown.reason === "server")
      expect(thrown.error).toBeInstanceOf(ApiError);
  });
});

describe("The sign-out dialog's backup and export", () => {
  it("says the backup was saved, and nothing when the person cancelled the picker", async () => {
    expect(await fileActionNote("backup", async () => true)).toBe(
      "Sauvegarde enregistrée",
    );
    expect(await fileActionNote("backup", async () => false)).toBeNull();
  });

  it("says the export is ready", async () => {
    expect(await fileActionNote("export", async () => true)).toBe(
      "Export prêt",
    );
  });

  it("asks for the 12 words first when the backup needs them", async () => {
    expect(
      await fileActionNote("backup", async () => {
        throw new NeedWordsError(true);
      }),
    ).toBe("Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord.");
  });

  it("says so when the file couldn't be written, never an unhandled rejection", async () => {
    const fail = vi.fn(async (): Promise<boolean> => {
      throw new Error("disk");
    });
    expect(await fileActionNote("backup", fail)).toBe(
      "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
    );
    expect(await fileActionNote("export", fail)).toBe(
      "L’export n’a pas abouti.",
    );
  });

  it("says nothing when the store can't write the file", async () => {
    expect(await fileActionNote("backup", undefined)).toBeNull();
  });
});

describe("after the account's deletion", () => {
  it("what exists nowhere else is told, with SUPPRIMER to type", () => {
    expect(
      forgetDialog({ kind: "cloud", unsent: 3, canExport: true, words: true }),
    ).toMatchObject({
      title: `Supprimer aussi les données de ce téléphone${NNBSP}?`,
      body: [
        "3 modifications n’ont pas été envoyées. Elles seront effacées avec le reste.",
        "Tes 12 mots ne sont pas encore notés. Sans eux ni un autre appareil, ton budget ne pourra plus être ouvert.",
      ],
      confirm: "Supprimer",
      typed: true,
      exportData: "Exporter mes données",
      showWords: "Voir mes mots",
    });
    expect(
      forgetDialog({ kind: "cloud", unsent: 1, canExport: true }).body,
    ).toEqual([
      "1 modification n’a pas été envoyée. Elle sera effacée avec le reste.",
    ]);
    expect(forgetDialog({ kind: "dataHome", canBackUp: true })).toMatchObject({
      typed: true,
      backup: "Enregistrer une sauvegarde",
    });
  });
});

describe("signing out from the lock", () => {
  it("asks the same, and offers nothing that reads the budget", () => {
    expect(
      lockedSignOutDialog({
        kind: "cloud",
        unsent: 2,
        canExport: true,
        words: true,
      }),
    ).toMatchObject({
      typed: true,
      backup: null,
      exportData: null,
      showWords: null,
    });
    expect(
      lockedSignOutDialog({ kind: "dataHome", canBackUp: true }),
    ).toMatchObject({
      typed: true,
      backup: null,
      body: ["Ce téléphone en est la seule copie."],
    });
  });
});

describe("what a removal that failed says", () => {
  it("the server's words, what is left here, or nothing went", () => {
    expect(removalNote(new ApiError(429, "rate_limited", "Attends."))).toBe(
      "Attends.",
    );
    expect(removalNote(new CleanupAfterWipeError(new Error("disk")))).toBe(
      "Ton budget n’a pas pu être entièrement effacé de ce téléphone. Reconnecte-toi, puis déconnecte-toi à nouveau.",
    );
    expect(removalNote(new Error("disk"))).toBe(
      "Les données de ce téléphone n’ont pas pu être effacées. Réessaie.",
    );
  });
});
