// What Réglages › Synchronisation tells under its switch (09-content § Offline
// and sync, proposed in the security round, the web's words): the server at an
// older key than this phone's, or at a day too far from this phone's.
import { type IsoDate, monthName, parseIsoDate } from "@pocket/shared";
import { takeRelayDate } from "@/data/local-store";
import { settle } from "@/ui/settle";

/** _Mots de récupération_' value while they don't open the Pocket's envelope. */
export const WORDS_TO_CHECK = "À vérifier";

const SERVER_BEHIND =
  "Le serveur propose une ancienne clé de ton budget. La synchronisation est en pause, et tout reste sur cet appareil.";

/** _Le serveur est au 24 décembre 2026, pas cet appareil. …_ */
export function serverDateLine(date: IsoDate): string {
  const [year, month, day] = parseIsoDate(date);
  const name = `${day === 1 ? "1er" : day} ${monthName(month, "long")} ${year}`;
  return `Le serveur est au ${name}, pas cet appareil. Si c’est la bonne date, utilise-la.`;
}

export function syncNotice(s: {
  /** The server went back to before this phone's key. */
  paused: boolean;
  relayDate: IsoDate | null;
}): { text: string; action?: { label: string; onPress(): void } } | null {
  if (s.paused) return { text: SERVER_BEHIND };
  if (s.relayDate === null) return null;
  return {
    text: serverDateLine(s.relayDate),
    action: {
      label: "Utiliser cette date",
      onPress: () => settle(takeRelayDate(), {}),
    },
  };
}
