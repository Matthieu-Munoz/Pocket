import { describe, expect, it } from "vitest";
import type { Cents, IsoDate } from "../domain/primitives";
import {
  addedMeta,
  approveTitle,
  dayMonthYear,
  deviceRevoked,
  KEYS_COPY,
  kitCreated,
  migrationPassed,
  notInList,
  percentText,
  quarantineLine,
  rotationProgress,
  syncStatusMeta,
  wordLabel,
} from "./copy";

const nbsp = (s: string) => s.replace(/[  ]/g, " ");

describe("the keys' strings", () => {
  it("the 12 words' screen: one step, no check (owner round 3, § 1)", () => {
    expect(KEYS_COPY.phraseIntro).toBe(
      "Écris-les sur papier, dans l’ordre. Ils rouvrent ton budget si tu perds ton téléphone.",
    );
    expect(KEYS_COPY.noted).toBe("C’est noté");
    expect(KEYS_COPY.wordsNoted).toBe("Notés");
    expect(KEYS_COPY.wordsNotNoted).toBe("Pas encore notés");
    expect(
      Object.keys(KEYS_COPY).filter((k) =>
        /^(verif|hiddenTitle|showWords|reviewWords|wordsChecked)/.test(k),
      ),
    ).toEqual([]);
  });

  it("fills 09-content's patterns", () => {
    expect(wordLabel(3)).toBe("Mot n° 3");
    expect(notInList("abeil")).toBe("« abeil » n’est pas dans la liste.");
    expect(approveTitle("Firefox sur Mac")).toBe(
      "Ajouter « Firefox sur Mac » à ton Pocket ?",
    );
    expect(deviceRevoked("Pixel 6", false)).toBe("Pixel 6 retiré");
    expect(deviceRevoked("Pixel 6", true)).toBe(
      "Pixel 6 retiré, nouvelle clé en place",
    );
    expect(rotationProgress(42)).toBe(
      "Nouvelle clé : rechiffrement de ton budget… 42 %",
    );
    expect(percentText(0.429)).toBe("42 %");
    expect(kitCreated(dayMonthYear("2026-12-11" as IsoDate))).toBe(
      "Créé le 11 décembre 2026",
    );
  });

  it("the remove dialog's help names the removed device, never the one in hand", () => {
    expect(KEYS_COPY.lostOrStolenHelp).toBe(
      "Pocket change alors la clé de ton budget, pour que l’appareil retiré ne puisse plus rien lire de nouveau.",
    );
  });

  it("says the day a device was added, written and spoken", () => {
    expect(addedMeta("2026-12-12" as IsoDate)).toEqual({
      text: "ajouté le 12 déc.",
      spoken: "ajouté le 12 décembre",
    });
    expect(addedMeta("2026-11-01" as IsoDate)).toEqual({
      text: "ajouté le 1er nov.",
      spoken: "ajouté le 1er novembre",
    });
  });

  it("names the data home's screen (09-content § Data home)", () => {
    expect(KEYS_COPY.dataHomeTitle).toBe(
      "Tes données sont sur un autre appareil",
    );
  });

  it("says the migration's check passed with the hero figure", () => {
    expect(nbsp(migrationPassed(50785 as Cents, "2027-01-04" as IsoDate))).toBe(
      "Tout est là : 507,85 € à dépenser jusqu’au 4 janvier, comme avant.",
    );
  });
});

describe("the sync status", () => {
  it("says the range line's states, with the counts", () => {
    expect(syncStatusMeta("idle", 0)).toBe("Chiffrée de bout en bout · à jour");
    expect(syncStatusMeta("syncing", 2)).toBe(
      "Chiffrée de bout en bout · envoi…",
    );
    expect(syncStatusMeta("sending", 2)).toBe(
      "Chiffrée de bout en bout · envoi…",
    );
    expect(syncStatusMeta("offline", 3)).toBe(
      "Chiffrée de bout en bout · hors ligne · 3 en attente",
    );
    expect(syncStatusMeta("offline", 0)).toBe(
      "Chiffrée de bout en bout · hors ligne",
    );
    expect(syncStatusMeta("failed", 3)).toBe(
      "Chiffrée de bout en bout · 3 non envoyées",
    );
    expect(syncStatusMeta("failed", 1)).toBe(
      "Chiffrée de bout en bout · 1 non envoyée",
    );
    // A pull that failed, everything sent: not up to date (B6).
    expect(syncStatusMeta("failed", 0)).toBe(
      "Chiffrée de bout en bout · en échec",
    );
    // True of every row the quarantine keeps: one a newer Pocket wrote, and
    // one of an older key a restored aside brought back, which no update
    // opens (it promises nothing).
    expect(quarantineLine(3)).toBe(
      "3 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté.",
    );
    expect(quarantineLine(1)).toBe(
      "1 élément ne peut pas être lu sur cet appareil. Il est gardé de côté.",
    );
  });
});
