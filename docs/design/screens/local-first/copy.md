# Local-first: copy for the new screens (approved, moved to 09-content)

> **The source is now [09-content.md](../../09-content.md).** Task K2 moved these strings there on 12 December 2026: the glossary, the copy library (Home banners, snackbars, confirmation dialogs) and Flow copy's _Setup_, _Month close_, _Offline and sync_, _Settings: Synchronisation, Appareils, Sécurité_, _Sign-in_, _Keys_, _Sync mode_, _Backups_ and _Account_. Lanes take strings from 09-content and change them there. This file stays as the design pass's record, unchanged below except for K2's line in the last paragraph.

Approved by the owner on 11 December 2026; wave K's design pass of the [local-first phase](../../../superpowers/plans/2026-12-11-local-first.md). Every string the new screens show, approved with the [mockups](README.md). At kick-off the orchestrator moves the approved strings into [09-content.md](../../09-content.md) (its sections in brackets below), and only then do lanes use them. 09-content is not edited here: Phase 6 owns it while it runs.

Shown with plain spaces, as 09-content does. `[n]`, `[appareil]`, `[mois]` are slots. Strings already in 09-content are marked (existing); the design's draft strings are marked (design) and kept word for word unless a note says why not.

## Glossary additions [Glossary]

| Concept (code)                 | UI term                      | Notes                                                                                                                                   |
| ------------------------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Cloud Sync (`syncMode: cloud`) | **Synchronisation**          | The existing word. On: _Synchronisation activée_; off: _Synchronisation désactivée_. Never _Cloud Sync_, _cloud_ or _synchro_ in the UI |
| Recovery phrase                | **12 mots de récupération**  | _Tes 12 mots de récupération_; short form _tes 12 mots_. Never _phrase secrète_, _seed_ or _mot de passe_                               |
| Recovery kit                   | **Kit de récupération**      | The printable page                                                                                                                      |
| Device                         | **Appareil**                 | A phone or a browser. Its label is editable: _Pixel 8_, _Firefox sur Mac_                                                               |
| Pairing                        | **Ajouter un appareil**      | The verb is _ajouter_; never _appairer_ or _associer_                                                                                   |
| Revoke                         | **Retirer cet appareil**     |                                                                                                                                         |
| Data home (`home_device_id`)   | **l’appareil de ton Pocket** | Only with sync off. _Ton Pocket est sur ton téléphone Pixel 8._                                                                         |
| Backup file (`.pocket`)        | **Sauvegarde chiffrée**      | The file `pocket-2026-12-11.pocket`. The plain export stays _Exporter mes données_ (Phase 6), which is readable by anyone               |
| App lock                       | **Verrouiller Pocket**       | The switch; the state is _Pocket est verrouillé_                                                                                        |
| End-to-end encrypted           | **chiffrée de bout en bout** | Used once, in the _Synchronisation_ row's meta and the privacy page; elsewhere say what it means (_le serveur ne peut pas les lire_)    |
| Google identity                | **compte Google** (existing) | Never _compte_ alone                                                                                                                    |

## Sign-in [Flow copy › Sign-in, new]

| Where                                  | French                                                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in screen line under the wordmark | _Ton budget personnel_ (existing: the web's meta description)                                                                                                                             |
| Button                                 | _Continuer avec Google_ (accounts plan)                                                                                                                                                   |
| Link                                   | _Confidentialité_ (accounts plan)                                                                                                                                                         |
| Cancelled                              | _Connexion annulée._ (accounts plan)                                                                                                                                                      |
| Google down                            | _Google ne répond pas. Réessaie dans un instant._ (accounts plan)                                                                                                                         |
| Sign-up closed (allowlist, `full`)     | _Pocket n’accepte pas encore de nouveaux comptes._ New: the allowlist refuses everyone but the owner, so _complet_ would lie                                                              |
| Session expired, sync on               | _Ta session a expiré. Reconnecte-toi pour envoyer tes modifications._ Replaces the accounts plan's two strings: the app keeps working while signed out (design § 8.5), only sending waits |
| Expired, as a Home banner (headline)   | _Reconnecte-toi pour synchroniser_                                                                                                                                                        |
| Expired banner action                  | _Se reconnecter_                                                                                                                                                                          |

## First run [Flow copy › Setup]

Shown once, after the first sign-in of a new Pocket, before _Premiers pas_. Android only: the web is always synced ([design § 4.4](../../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#44-the-web-with-cloud-sync-off)).

| Where                  | French                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Title                  | _Où garder ton budget ?_                                                                                                                         |
| Option 1 (preselected) | _Sur tes appareils, synchronisé_                                                                                                                 |
| Option 1 supporting    | _Chiffré sur ce téléphone avant d’être envoyé : le serveur ne peut pas le lire. Tu le retrouves sur ton ordinateur et sur un nouveau téléphone._ |
| Option 1 badge         | _Recommandé_                                                                                                                                     |
| Option 2               | _Garder sur ce téléphone_ (design)                                                                                                               |
| Option 2 supporting    | _Rien ne part sur le serveur. Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget._                                                    |
| Footnote               | _Tu pourras changer dans Réglages › Synchronisation._                                                                                            |
| Button                 | _Continuer_ (existing)                                                                                                                           |

**The owner's migration** (first launch of the local-first APK over the Phase 6 one, [design § 11](../../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#11-migration-of-production-backups-and-rollback)): no choice screen; sync is on.

| Where                         | French                                                                                                   |
| ----------------------------- | -------------------------------------------------------------------------------------------------------- |
| Progress title                | _Pocket passe en mode chiffré_                                                                           |
| Steps (one line each, ticked) | _Envoi des opérations en attente_ · _Copie de ton budget sur ce téléphone_ · _Vérification des chiffres_ |
| Check passed                  | _Tout est là : 785,65 € à dépenser jusqu’au 4 janvier, comme avant._                                     |
| Check failed                  | _Les chiffres ne correspondent pas. Rien n’a été changé : Pocket fonctionne comme avant._                |
| Check failed action           | _Réessayer_ (existing)                                                                                   |
| Next                          | _Continuer_ (then the 12 words)                                                                          |

## The 12 words [Flow copy › Keys, new]

| Where                                     | French                                                                                                                |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Home banner headline (priority 0)         | _Note tes 12 mots de récupération_ (design)                                                                           |
| Home banner supporting                    | _Ils ouvrent ton budget sur un nouvel appareil._                                                                      |
| Home banner action                        | _Les noter_                                                                                                           |
| Screen title                              | _Tes 12 mots de récupération_                                                                                         |
| Intro                                     | _Écris-les sur papier, dans l’ordre. Avec ton compte Google, ils ouvrent ton budget sur un nouvel appareil._          |
| The warning (always visible)              | _Sans ces mots, personne ne pourra récupérer tes données, même pas nous._ (design)                                    |
| Hint                                      | _Pas de capture d’écran ni de note dans le téléphone : si tu le perds, tu perds aussi les mots._                      |
| Hidden state (before reveal)              | _Personne ne regarde ?_ / _Afficher les mots_                                                                         |
| Primary                                   | _Je les ai notés_                                                                                                     |
| Secondary                                 | _Imprimer le kit de récupération_                                                                                     |
| Later (setup only)                        | _Plus tard_                                                                                                           |
| Verify title                              | _Vérifions trois mots_                                                                                                |
| Verify field labels                       | _Mot n° 3_, _Mot n° 7_, _Mot n° 11_                                                                                   |
| Verify hint                               | _Avec ou sans accents. Les 4 premières lettres suffisent._                                                            |
| Verify wrong word                         | _Ce n’est pas le mot n° 7._                                                                                           |
| Verify button                             | _Vérifier_                                                                                                            |
| Verify back                               | _Revoir les mots_                                                                                                     |
| Verified snackbar                         | _Mots de récupération vérifiés_                                                                                       |
| Kit title (printed)                       | _Kit de récupération Pocket_                                                                                          |
| Kit fields                                | _Compte Google_, _Créé le 11 décembre 2026_, _Tes 12 mots_                                                            |
| Kit how-to                                | _Pour retrouver ton budget : installe Pocket, connecte-toi avec ce compte Google, puis choisis « J’ai mes 12 mots »._ |
| Kit care                                  | _Range cette feuille avec tes papiers importants. Avec ces mots et ton compte Google, on peut lire ton budget._       |
| Settings row (status)                     | _Mots de récupération_ · _Vérifiés_ / _Pas encore notés_                                                              |
| Change (settings action)                  | _Changer mes mots de récupération_                                                                                    |
| Change dialog title                       | _Changer tes 12 mots ?_                                                                                               |
| Change dialog body                        | _Les anciens n’ouvriront plus ton budget. Ils ouvrent encore les sauvegardes faites avant aujourd’hui._               |
| Change dialog buttons                     | _Changer_, _Annuler_                                                                                                  |
| Needed before the first backup (sync off) | _Une sauvegarde s’ouvre avec tes 12 mots. Note-les d’abord._                                                          |

## Adding a device [Flow copy › Keys]

| Where                                   | French                                                                                                                                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New device title (web, or a new phone)  | _Ajoute cet appareil à ton Pocket_                                                                                                                                   |
| Steps (numbered)                        | _Ouvre Pocket sur ton téléphone._ (a new phone: _Ouvre Pocket sur ton autre téléphone._) · _Va dans Réglages › Appareils › Ajouter un appareil._ · _Scanne ce code._ |
| QR expiry                               | _Valable 5 minutes_                                                                                                                                                  |
| QR expired                              | _Ce code a expiré._ / _Nouveau code_                                                                                                                                 |
| Remember (web only, checked)            | _Se souvenir de ce navigateur_                                                                                                                                       |
| Remember help                           | _Décoche-le sur un ordinateur partagé : il faudra ajouter ce navigateur à chaque visite._                                                                            |
| Fallback link                           | _Je n’ai pas mon téléphone_ (design) → _J’ai mes 12 mots_ screen                                                                                                     |
| Waiting after the scan                  | _Confirme sur ton téléphone…_                                                                                                                                        |
| First sync                              | _Récupération de tes données…_ (design) and the percent _42 %_                                                                                                       |
| Approving: entry (Appareils)            | _Ajouter un appareil_                                                                                                                                                |
| Camera permission                       | _Pocket a besoin de l’appareil photo pour scanner le code._ / _Autoriser_                                                                                            |
| Camera denied                           | _L’appareil photo est désactivé pour Pocket._ / _Ouvrir les réglages_ (existing pattern)                                                                             |
| Scanner title                           | _Scanne le code de l’autre appareil_                                                                                                                                 |
| Not a Pocket code                       | _Ce code n’est pas un code Pocket._                                                                                                                                  |
| Confirm dialog title                    | _Ajouter « Firefox sur Mac » à ton Pocket ?_ (design: _Ajouter « [appareil] » à ton Pocket ?_)                                                                       |
| Confirm dialog body                     | _Il pourra lire et modifier ton budget. Tu pourras le retirer dans Appareils._                                                                                       |
| Confirm buttons                         | _Ajouter_, _Annuler_                                                                                                                                                 |
| Added snackbar                          | _Firefox sur Mac ajouté_ (_[appareil] ajouté_)                                                                                                                       |
| Pairing failed (expired, wrong account) | _L’ajout n’a pas abouti. Affiche un nouveau code et réessaie._                                                                                                       |
| Phrase entry title                      | _J’ai mes 12 mots_                                                                                                                                                   |
| Phrase entry hint                       | _Avec ou sans accents. Les 4 premières lettres suffisent._                                                                                                           |
| Unknown word                            | _« abeil » n’est pas dans la liste._                                                                                                                                 |
| Wrong phrase                            | _Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre._                                                                                                              |
| Phrase entry button                     | _Ouvrir mon budget_                                                                                                                                                  |

## Web unlock [Flow copy › Keys]

| Where                                   | French                                                                                               |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Locked title (not remembered, reloaded) | _Ce navigateur ne garde pas ta clé_                                                                  |
| Locked body                             | _Tu as choisi de ne pas t’en souvenir. Ajoute-le à nouveau avec ton téléphone, ou tape tes 12 mots._ |
| Actions                                 | _Scanner avec mon téléphone_ (shows the QR), _J’ai mes 12 mots_, _Se déconnecter_                    |
| Revoked browser                         | _Ce navigateur a été retiré de ton Pocket._ / _L’ajouter à nouveau_                                  |

## Appareils [Screen copy, Réglages]

| Where                      | French                                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Section and screen title   | _Appareils_                                                                                                                                                                         |
| Row meta, this one         | _Cet appareil_                                                                                                                                                                      |
| Row meta, others           | _Vu aujourd’hui_, _Vu hier_, _Vu il y a 2 jours_, _Vu le 3 nov._; two devices of one name add the day each was added, this one included: _Vu aujourd’hui · ajouté le 12 déc._ (web) |
| Row actions (sheet)        | _Renommer_, _Retirer cet appareil_ (design)                                                                                                                                         |
| Rename field               | _Nom de l’appareil_                                                                                                                                                                 |
| Revoke dialog title        | _Retirer « Pixel 6 » ?_                                                                                                                                                             |
| Revoke dialog body         | _Il ne pourra plus rien recevoir ni envoyer. Ce qu’il affiche déjà y reste._                                                                                                        |
| Lost or stolen (checkbox)  | _Il a été perdu ou volé_                                                                                                                                                            |
| Lost help                  | _Pocket change alors la clé de ton budget, pour que l’appareil retiré ne puisse plus rien lire de nouveau._                                                                         |
| Revoke buttons             | _Retirer_, _Annuler_                                                                                                                                                                |
| Rotation progress          | _Nouvelle clé : rechiffrement de ton budget… 42 %_                                                                                                                                  |
| Rotation offline           | _Disponible en ligne_ (existing)                                                                                                                                                    |
| Revoked snackbar           | _Pixel 6 retiré_                                                                                                                                                                    |
| Revoked + rotated snackbar | _Pixel 6 retiré, nouvelle clé en place_                                                                                                                                             |
| Revoke this one            | not offered: _Se déconnecter_ is the way                                                                                                                                            |

## Synchronisation section [Screen copy, Réglages]

| Where                            | French                                                                                                                                                                                                         |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Section title                    | _Synchronisation_ (existing word)                                                                                                                                                                              |
| Switch                           | _Synchroniser mes appareils_                                                                                                                                                                                   |
| On, meta                         | _Chiffrée de bout en bout · à jour_; then the range line's segments (existing): _envoi…_, _hors ligne · 3 en attente_, _3 non envoyées_                                                                        |
| Off, meta                        | _Ton budget est seulement sur ce téléphone._                                                                                                                                                                   |
| Rows (on)                        | _Appareils_ (_3_), _Mots de récupération_ (_Vérifiés_), _Changer mes mots de récupération_                                                                                                                     |
| Rows (off)                       | _Sauvegarde chiffrée_ (_Dernière : le 1er déc._ / _Jamais_), _Sauvegarder maintenant_, _Restaurer une sauvegarde_                                                                                              |
| Danger row                       | _Repartir de zéro_                                                                                                                                                                                             |
| Start-over dialog title          | _Repartir de zéro ?_                                                                                                                                                                                           |
| Start-over dialog body           | _Ton budget sera effacé de tous tes appareils et du serveur, et une nouvelle clé sera créée. Pense à exporter tes données avant._                                                                              |
| Start-over confirm field         | _Écris RECOMMENCER pour confirmer_                                                                                                                                                                             |
| Start-over buttons               | _Repartir de zéro_ (error colour text), _Annuler_                                                                                                                                                              |
| Quarantine count (status sheet)  | _3 éléments ne peuvent pas être lus sur cet appareil. Ils sont gardés de côté._ (_[n] éléments…_; one: _1 élément ne peut pas être lu sur cet appareil. Il est gardé de côté._; the same for `ops_unreadable`) |
| Conflict note (operation detail) | _Modifiée ailleurs, puis remplacée par cette version._ (existing)                                                                                                                                              |

## Turning sync on [Flow copy › Sync mode]

From the data home only, online.

| Where                  | French                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sheet title            | _Activer la synchronisation ?_                                                                                                                               |
| Sheet body             | _Ton budget est chiffré sur ce téléphone, puis envoyé : le serveur ne peut pas le lire. Ensuite, tu pourras ajouter ton ordinateur ou un nouveau téléphone._ |
| Buttons                | _Activer_, _Annuler_                                                                                                                                         |
| No 12 words yet        | the 12-words screen, then the verify step, then the upload                                                                                                   |
| Upload                 | _Envoi chiffré de tes données… 42 %_ (design)                                                                                                                |
| Done snackbar          | _Synchronisation activée_                                                                                                                                    |
| Done, next step (card) | _Ajoute ton ordinateur : ouvre pocket-app.fr et scanne le code._ / _Ajouter un appareil_                                                                     |
| Offline                | _Disponible en ligne_ (existing)                                                                                                                             |

## Turning sync off [Flow copy › Sync mode]

From any device, online. Three steps, one screen each on Android, a dialog with steps on the web.

| Where                          | French                                                                                                                                                                                                                |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Step 1 title                   | _Quel appareil garde ton budget ?_ (design: _Quel appareil garde tes données ?_; _budget_ is the word the rest of the flow uses)                                                                                      |
| Step 1 rows                    | Android devices only, this one first and preselected: _Pixel 8_ · _Cet appareil_                                                                                                                                      |
| Step 1 note (web)              | _Un navigateur ne peut pas être la seule copie : choisis un téléphone._                                                                                                                                               |
| Step 1 chosen device offline   | _Pixel 6 doit être en ligne et à jour. Ouvre Pocket dessus, puis réessaie._                                                                                                                                           |
| Step 2 title                   | _Sauvegarde chiffrée_ (design)                                                                                                                                                                                        |
| Step 2 checkbox (checked)      | _Enregistrer une sauvegarde d’abord_                                                                                                                                                                                  |
| Step 2 help                    | _Après ça, Pixel 8 sera la seule copie de ton budget. La sauvegarde s’ouvre avec tes 12 mots._                                                                                                                        |
| Step 2 unchecked warning       | _Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget._                                                                                                                                                      |
| Step 3 title (confirm)         | _Désactiver la synchronisation ?_                                                                                                                                                                                     |
| Step 3 body                    | _Les autres appareils ne verront plus tes données. La copie chiffrée sur le serveur sera supprimée._ (design)                                                                                                         |
| Step 3 buttons                 | _Désactiver_, _Annuler_                                                                                                                                                                                               |
| Done snackbar                  | _Synchronisation désactivée_                                                                                                                                                                                          |
| Another Android device, after  | Title _Synchronisation désactivée sur Pixel 8_ / _Ton budget est maintenant seulement sur Pixel 8. Ce téléphone n’en a plus qu’une ancienne copie._ / _Exporter mes données_, _Supprimer les données de cet appareil_ |
| Another device, unsent changes | _3 modifications n’ont pas pu être envoyées : la synchronisation a été désactivée sur Pixel 8._ (design) / _Exporter ces modifications_, _Les supprimer_                                                              |
| Delete unsent, dialog          | _Supprimer ces 3 modifications ?_ / _Elles ne sont que sur ce téléphone._ / _Supprimer_, _Annuler_                                                                                                                    |

## The data-home screen [Flow copy › Sync mode]

A full screen in place of Home, never over figures ([design § 8.4](../../../superpowers/specs/2026-12-11-local-first-e2ee-design.md#84-a-new-device-while-cloud-sync-is-off)).

| Where                                | French                                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Title                                | _Tes données sont sur un autre appareil_ (design)                                                                                                      |
| Body                                 | _Ton Pocket est sur ton téléphone Pixel 8 (vu il y a 2 jours). La synchronisation est désactivée, donc cet appareil ne peut pas les voir._ (design)    |
| How to                               | _Pour les retrouver ici : sur ton téléphone, ouvre Réglages › Synchronisation et active-la. Puis reviens ici._ (design)                                |
| Primary                              | _J’ai activé la synchronisation_ (design)                                                                                                              |
| Still off (snackbar)                 | _La synchronisation est toujours désactivée sur Pixel 8._                                                                                              |
| Web only                             | _Installer l’app Android_ (design)                                                                                                                     |
| Android only                         | _Je n’ai plus ce téléphone_ (design)                                                                                                                   |
| No-phone sheet options               | _Restaurer une sauvegarde_ (_Un fichier .pocket et tes 12 mots._) · _Recommencer à zéro sur cet appareil_ (_Le budget de Pixel 8 ne viendra pas ici._) |
| Start-fresh dialog title             | _Recommencer à zéro ?_                                                                                                                                 |
| Start-fresh dialog body              | _Ce téléphone devient celui de ton Pocket, avec un budget vide. Celui de Pixel 8 ne viendra pas ici, même s’il revient._                               |
| Start-fresh field                    | _Écris RECOMMENCER pour confirmer_                                                                                                                     |
| Start-fresh buttons                  | _Recommencer_, _Annuler_                                                                                                                               |
| Old phone, back online (full screen) | _Cet appareil n’est plus celui de ton Pocket._ / _Tes données y restent tant que tu ne les supprimes pas._ (design)                                    |
| Old phone actions                    | _Exporter mes données_, _Enregistrer une sauvegarde_, _Garder les données de cet appareil_, _Supprimer les données de cet appareil_                    |
| Keep this one, dialog title          | _Garder les données de cet appareil ?_                                                                                                                 |
| Keep this one, dialog body           | _La synchronisation sera activée ici. Le budget commencé sur Pixel 9 sera supprimé._                                                                   |
| Keep this one, buttons               | _Garder celles-ci_, _Annuler_                                                                                                                          |

## Backups [Flow copy › Backups, new]

| Where                                    | French                                                                                                                                                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File name                                | `pocket-2026-12-11.pocket`                                                                                                                                                                                                             |
| Saved snackbar                           | _Sauvegarde enregistrée_                                                                                                                                                                                                               |
| Close, last step (sync off)              | _Dernière sauvegarde : il y a 34 jours._ / _Sauvegarder maintenant_                                                                                                                                                                    |
| Plain export warning (existing screen)   | _Ce fichier est lisible par qui l’ouvre._                                                                                                                                                                                              |
| Restore title                            | _Restaurer une sauvegarde_                                                                                                                                                                                                             |
| Restore steps                            | _Choisis le fichier .pocket_ · then _J’ai mes 12 mots_                                                                                                                                                                                 |
| Restoring                                | _Restauration… 42 %_                                                                                                                                                                                                                   |
| Not a backup                             | _Ce fichier n’est pas une sauvegarde Pocket._                                                                                                                                                                                          |
| Wrong words for it                       | _Ces mots n’ouvrent pas cette sauvegarde._                                                                                                                                                                                             |
| Store present, key missing (full screen) | _La clé de ton budget n’est plus sur ce téléphone._ / _Ça arrive après un transfert de téléphone. Retrouve ton budget avec un autre appareil ou tes 12 mots._ / _Ajouter cet appareil_, _J’ai mes 12 mots_, _Restaurer une sauvegarde_ |

## App lock [Screen copy, Réglages › Sécurité, new]

| Where                       | French                                                                            |
| --------------------------- | --------------------------------------------------------------------------------- |
| Section                     | _Sécurité_                                                                        |
| Switch                      | _Verrouiller Pocket_ (design)                                                     |
| Help                        | _Empreinte ou code du téléphone, à l’ouverture et après 5 minutes sans Pocket._   |
| No screen lock on the phone | _Ajoute d’abord un verrouillage d’écran à ton téléphone._ / _Ouvrir les réglages_ |
| Lock screen                 | _Pocket est verrouillé_ / _Déverrouiller_                                         |
| System prompt title         | _Déverrouiller Pocket_                                                            |

## Signing out and deleting [Flow copy › Account]

| Where                                     | French                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Settings section                          | _Compte Google_ (accounts plan)                                                                          |
| Actions                                   | _Se déconnecter_, _Se déconnecter partout_, _Supprimer mon compte_ (accounts plan)                       |
| Sign out, sync on, title                  | _Se déconnecter ?_                                                                                       |
| Sign out, sync on, body                   | _Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils._   |
| … with unsent changes                     | _3 modifications ne sont pas encore envoyées. Reconnecte-toi en ligne d’abord, ou elles seront perdues._ |
| Sign out, sync off (the data home), title | _Se déconnecter et effacer ton budget ?_                                                                 |
| … body                                    | _Ce téléphone en est la seule copie. Enregistre d’abord une sauvegarde chiffrée._                        |
| … actions                                 | _Enregistrer une sauvegarde_, field _Écris SUPPRIMER pour confirmer_ (accounts plan), _Se déconnecter_   |
| Delete account, after the request         | _Supprimer aussi les données de ce téléphone ?_ (design) / _Garder_, _Supprimer_                         |

## Close and sync [Flow copy › Month close]

| Where                                  | French                                         |
| -------------------------------------- | ---------------------------------------------- |
| Close waits for the device to catch up | _Envoi de tes modifications avant la clôture…_ |
| Close offline, sync on                 | _Disponible en ligne_ (existing)               |

## Still open (found while drawing the boards)

Strings the boards needed that this deck didn't have. Approved by the owner with the rest on 11 December (the board's restore button changes to _Restaurer_ when K2 writes the screen doc):

| Where                                              | Proposed French                                                                                                                               | Note                                                                               |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Restore from a backup, the button                  | _Restaurer_                                                                                                                                   | The board reuses _Ouvrir mon budget_ for now                                       |
| Old phone, _Supprimer les données de cet appareil_ | _Supprimer les données de ce téléphone ?_ / _Exporte-les d’abord si tu veux les garder. Ça ne peut pas être annulé._ / _Annuler_, _Supprimer_ | No confirmation copy yet; the same dialog serves turning sync off on another phone |
| Web, _Se souvenir de ce navigateur_ unchecked      | (none needed)                                                                                                                                 | Design §16.10's _Ne pas se souvenir_ is the unchecked box, not a button            |
| Web dialog for turning sync off, back arrow        | _Retour_ (existing accessible name)                                                                                                           | Icon-only                                                                          |
| Revoked browser page                               | _Se déconnecter_ (existing)                                                                                                                   | Reused from the locked page                                                        |

System UI, not Pocket copy (check against Android's French at build time): the save dialog's _Téléchargements_, _Enregistrer_, _Nom du fichier_; the BiometricPrompt's _Annuler_. The conflict note's icon: the boards use `history`, patterns.md § Conflicts says `info`; K2 settles it. Settled by K2: `info` (`history` already marks _Avant Pocket_ entries, [07-iconography](../../07-iconography.md#transaction-types)), and the restore button is _Restaurer_.
