import { NARROW_NBSP as N } from "@pocket/shared";
import type { Metadata } from "next";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";
import { env } from "@/server/env";
import {
  ReadingList,
  ReadingPage,
  ReadingSection,
  TextLink,
} from "./reading-page";

export const metadata: Metadata = { title: "Confidentialité" };

/**
 * The address a person writes to about their data (GDPR Art. 13: the
 * controller's contact): `POCKET_CONTACT_EMAIL` through the server's env,
 * read at request time.
 */
export function privacyContact(): string | null {
  return env.POCKET_CONTACT_EMAIL;
}

/** Where the contact shows: under _Qui fait Pocket_, or under _Tes droits_. */
type ContactSpot = "who" | "rights";

/**
 * /confidentialite, public (accounts design § Leaving, with the facts of the
 * local-first design §9): who runs Pocket and how to reach them, what the
 * server keeps and never knows, what still shows, why, where, for how long,
 * and the person's rights. The owner reviews this text before Google's
 * consent screen is published with it. The page is prerendered; only the
 * contact is read at request time.
 */
export default function PrivacyPage() {
  return (
    <PrivacyContent
      contactNote={(spot) => (
        <Suspense fallback={null}>
          <RuntimeContactNote spot={spot} />
        </Suspense>
      )}
    />
  );
}

async function RuntimeContactNote({ spot }: { spot: ContactSpot }) {
  // The contact comes from the server's environment, not the build's.
  await connection();
  return <ContactNote spot={spot} contact={privacyContact()} />;
}

function ContactLink({ address }: { address: string }) {
  return <TextLink href={`mailto:${address}`}>{address}</TextLink>;
}

/** The contact's line, or nothing without an address. */
export function ContactNote({
  spot,
  contact,
}: {
  spot: ContactSpot;
  contact: string | null;
}) {
  if (!contact) return null;
  if (spot === "who") {
    return (
      <p>
        Pour me joindre{N}: <ContactLink address={contact} />
      </p>
    );
  }
  return (
    <p>
      Pour exercer ces droits ou pour toute question, écris à{" "}
      <ContactLink address={contact} />.
    </p>
  );
}

export function PrivacyContent({
  contactNote,
}: {
  contactNote: (spot: ContactSpot) => ReactNode;
}) {
  return (
    <ReadingPage
      title="Confidentialité"
      intro={
        <p>
          Pocket est une application de budget personnel. Avec la
          synchronisation, ton budget est chiffré sur ton appareil avant d’être
          envoyé{N}: la copie du serveur est chiffrée de bout en bout, et le
          serveur ne peut pas la lire.
        </p>
      }
    >
      <ReadingSection title="Qui fait Pocket">
        <p>
          Pocket est développé et hébergé par une seule personne, à titre privé.
          L’application est gratuite, sans publicité, et rien n’est vendu ni
          partagé.
        </p>
        {contactNote("who")}
      </ReadingSection>

      <ReadingSection title="Ce que le serveur garde">
        <ReadingList>
          <li>
            Ton compte Google{N}: son identifiant, ton adresse e-mail, ton nom
            et l’adresse de ta photo.
          </li>
          <li>
            Tes connexions{N}: une empreinte de chaque session, jamais la
            session elle-même, avec ses dates et son type (web ou Android).
          </li>
          <li>
            Tes appareils{N}: leur type, le nom que tu leur donnes, leur clé
            publique, la version de l’app, et les dates d’ajout, de dernière
            visite et de retrait.
          </li>
          <li>
            La synchronisation{N}: activée ou non, l’appareil qui garde ton
            budget quand elle est désactivée, et le numéro de la clé en cours.
          </li>
          <li>
            Avec la synchronisation, la copie chiffrée de ton budget. La clé
            reste sur tes appareils et dans tes 12 mots de récupération{N}: le
            serveur ne peut pas la lire.
          </li>
          <li>
            Les tentatives de connexion, avec une empreinte de l’adresse IP,
            pendant 24 heures, pour limiter les essais.
          </li>
          <li>
            La date d’une demande de suppression de ton compte, ou de sa
            suspension.
          </li>
          <li>
            Si tu as été invité{N}: l’adresse e-mail de l’invitation, même avant
            ta première connexion.
          </li>
        </ReadingList>
      </ReadingSection>

      <ReadingSection title="Ce que le serveur ne sait pas">
        <p>
          Aucun montant, aucun nom de ligne, de groupe, de compte, de poche ou
          d’étiquette, aucune note, aucune date d’opération. Pocket n’utilise
          aucun outil de mesure d’audience ni de suivi des erreurs.
        </p>
        <p>
          Si tu désactives la synchronisation dans l’appli Android, ton budget
          reste sur ton téléphone{N}: rien n’en part sur le serveur, à part ton
          compte et tes appareils. La copie chiffrée qui était sur le serveur
          est alors supprimée.
        </p>
      </ReadingSection>

      <ReadingSection title="Ce qui se voit quand même">
        <p>
          Le serveur voit quand tu synchronises, à peu près combien d’éléments
          contient ton budget et la taille de ce qui est envoyé. Cloudflare, par
          où passent les connexions, voit ton adresse IP. Les journaux du
          serveur ne gardent ni le contenu des envois ni ton adresse IP.
        </p>
      </ReadingSection>

      <ReadingSection title="Pourquoi">
        <p>
          Pour te connecter, synchroniser tes appareils et protéger le service
          contre les abus. Je peux aussi consulter les informations de ton
          compte et de tes appareils pour répondre à une demande d’assistance ou
          suspendre un accès. Je ne peux pas ouvrir ton budget.
        </p>
        <p>
          Des compteurs quotidiens indiquent le nombre d’inscriptions,
          d’appareils vus par le serveur, de synchronisations et d’échecs, ainsi
          que le volume de stockage utilisé. Ces statistiques ne contiennent ni
          nom ni adresse e-mail.
        </p>
      </ReadingSection>

      <ReadingSection title="Où">
        <p>
          Sur un serveur loué chez OVH, en France. Les connexions passent par
          Cloudflare.
        </p>
      </ReadingSection>

      <ReadingSection title="Combien de temps">
        <p>
          Tant que ton compte existe. Après une demande de suppression, ton
          compte et la copie chiffrée de ton budget sont supprimés 30 jours plus
          tard{N}; te reconnecter avant annule la demande. Ton invitation est
          supprimée avec ton compte. Si tu n’en as jamais créé, elle est gardée
          jusqu’à ce que je la retire{N}: écris-moi pour l’effacer.
        </p>
        <p>
          Je conserve un journal des consultations de fiches et des actions
          administratives pendant six mois. La suppression du compte retire son
          identifiant de ce journal.
        </p>
        <p>
          Les sauvegardes du serveur sont gardées 14 jours. Si l’une d’elles
          devait être restaurée, les comptes supprimés entre-temps seraient
          supprimés à nouveau.
        </p>
      </ReadingSection>

      <ReadingSection title="Tes droits">
        <ReadingList>
          <li>
            Récupérer toutes tes données{N}: Réglages, Mes données, Exporter en
            CSV ou Exporter en JSON. Comme le serveur ne peut pas lire ton
            budget, c’est ton appareil qui prépare l’export.
          </li>
          <li>
            Supprimer ton compte{N}: Réglages, Compte Google, Supprimer mon
            compte (
            <TextLink href="/compte/supprimer">
              comment supprimer ton compte
            </TextLink>
            ).
          </li>
          <li>
            Demander l’accès, la rectification ou l’effacement de tes données de
            compte, et adresser une réclamation à la CNIL.
          </li>
        </ReadingList>
        {contactNote("rights")}
      </ReadingSection>
    </ReadingPage>
  );
}
