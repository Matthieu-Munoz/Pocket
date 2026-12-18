import { NARROW_NBSP as N } from "@pocket/shared";
import type { Metadata } from "next";
import { RequestTimeHole } from "@/app/at-request-time";
import {
  ReadingList,
  ReadingPage,
  ReadingSection,
  TextLink,
} from "@/app/confidentialite/reading-page";
import { signInHref } from "@/app/connexion/next-path";
import { Button } from "@/ui/system/button";

export const metadata: Metadata = { title: "Supprimer ton compte" };

/**
 * /compte/supprimer, public: how to delete a Pocket account without the app
 * at hand (accounts design § Leaving; the URL Google Play asks for, local-first
 * design §9.4): sign in, then _Réglages_ › _Compte Google_ › _Supprimer mon
 * compte_.
 */
export default function DeleteAccountPage() {
  return (
    <ReadingPage
      title="Supprimer ton compte"
      intro={
        <p>
          Tu peux supprimer ton compte Pocket à tout moment, sur le web ou dans
          l’appli Android.
        </p>
      }
    >
      <ReadingSection title="Comment faire">
        <ol className="flex list-decimal flex-col gap-2 ps-6">
          <li>Connecte-toi à Pocket, sur le web ou dans l’appli Android.</li>
          <li>Ouvre Réglages, puis la section Compte Google.</li>
          <li>
            Choisis Supprimer mon compte, puis écris SUPPRIMER pour confirmer.
          </li>
        </ol>
        <div>
          <Button variant="secondary" href={signInHref("/settings")}>
            Se connecter
          </Button>
        </div>
      </ReadingSection>

      <ReadingSection title="Ce qui est supprimé">
        <ReadingList>
          <li>
            Ton compte{N}: ton adresse e-mail, ton nom et l’adresse de ta photo
            Google.
          </li>
          <li>Tes sessions et la liste de tes appareils.</li>
          <li>La copie chiffrée de ton budget sur le serveur.</li>
        </ReadingList>
        <p>
          Ton compte et la copie chiffrée de ton budget sont supprimés 30 jours
          après ta demande. Te reconnecter avant annule la demande.
        </p>
        <p>
          Tes sessions sont fermées tout de suite, partout. Les sauvegardes du
          serveur sont gardées 14 jours, puis effacées. Ce qui est sur tes
          appareils y reste jusqu’à ce que tu le supprimes. Pour garder ton
          budget, exporte-le d’abord (Réglages, Mes données).
        </p>
        <p>
          Plus de détails dans la page{" "}
          <TextLink href="/confidentialite">Confidentialité</TextLink>.
        </p>
      </ReadingSection>
      <RequestTimeHole />
    </ReadingPage>
  );
}
