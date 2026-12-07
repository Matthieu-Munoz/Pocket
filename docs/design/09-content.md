# 9. Content: voice, vocabulary and copy

The UI is in French (spec). These docs are in English; every UI string below is given in French with its meaning. When a component or screen spec shows a label, it must come from this file. If a needed string isn't here, add it here first.

## Voice

Pocket talks like a calm, precise friend who's good with money: short sentences, plain words, numbers first.

| Pocket sounds | Not |
|---|---|
| *Il reste 412 € jusqu'au 4 janvier.* | *Félicitations ! Vous gérez super bien votre budget 🎉* |
| *Sorties : 20 € de plus que prévu.* | *Attention, budget dépassé !* |
| *Pas de connexion. La dépense sera envoyée plus tard.* | *Erreur réseau (code 503).* |
| *Supprimer cette dépense ?* | *Êtes-vous sûr de vouloir supprimer définitivement cet élément ?* |

Rules:

- **Tutoiement** (*tu*) everywhere, as decided in [01-direction.md](01-direction.md#design-decisions-log) (D11). Address the user only when it helps; most labels don't need a pronoun.
- **Numbers first.** *412 € par jour*, not *Votre budget quotidien est de 412 €*.
- **No exclamation marks.** No emoji in UI copy.
- **No guilt, no praise.** Describe, don't judge. No *bravo*, *attention*, *oups*.
- **Errors say what happened and what to do**, in the interface's voice. They don't apologise (*Désolé…*) and are never vague.
- **Empty states invite one action**, in one sentence.
- **One name per thing, everywhere.** The button *Clôturer juillet* leads to a snackbar *Juillet clôturé*. Use the glossary terms exactly.
- **Sentence case**, French typography (see [03-typography.md](03-typography.md#french-typography-details)).

## Glossary

The French UI term for every concept in [../spec/02-concepts.md](../spec/02-concepts.md). Code keeps the English names.

| Concept (code) | UI term | Notes |
|---|---|---|
| Left to spend | **Reste à dépenser** | The home number. Never shortened to *Reste*. |
| Per day | **par jour** | *41 € par jour* |
| Left this week | **cette semaine** | *120 € cette semaine* |
| Budget month | **mois** | With its dates when they aren't the calendar month: *Décembre (5 déc. au 4 janv.)* |
| Week | **semaine** | Monday to Sunday |
| Group | **Groupe** | |
| Line | **Ligne** | *Une ligne du plan.* Never *poste* or *catégorie*. |
| Line kinds | **Revenu**, **Charge**, **Dépense courante**, **Épargne** | Plural section titles: *Revenus*, *Charges*, *Dépenses courantes*, *Épargne* |
| Plan | **Plan** | Verb: *prévoir* |
| Planned | **prévu** | *140 € prévus* |
| Actual | **réel** | Column header *Réel*; in sentences use the amount alone |
| Schedule / frequency | **Fréquence** | Options: *Tous les mois*, *Chaque semaine*, *Tous les 2 mois*, *Tous les 3 mois*, *Tous les 6 mois*, *Tous les ans*, *Une seule fois* |
| Due day (bill) | **Prélevé le** | *Prélevé le 5* |
| Due day (income) | **Reçu le** | *Reçu le 5* |
| Start / end month | **À partir de** / **Jusqu'à** | |
| Month override | **Montant différent pour [mois]** | Action: *Changer pour ce mois seulement* |
| Automatic flag | **Automatique** | Helper: *Enregistré tout seul le jour prévu.* |
| Due (automatic off) | **À valider** | Action: *Valider* |
| Subscription flag | **Abonnement** | |
| Rollover | **Report** | Switch label: *Reporter le reste au mois suivant* |
| Archived | **Archivée** (line), **Archivé** (account) | Action: *Archiver*, *Désarchiver* |
| Instalment purchase | **Paiement en plusieurs fois** | *Ordinateur : 2 paiements sur 4* |
| Transaction | **Opération** | List screen is *Activité* |
| Expense | **Dépense** | |
| Income | **Revenu** | |
| Refund | **Remboursement** | |
| Transfer | **Virement** | |
| Adjustment | **Ajustement** | *Ajustement de solde* |
| Unplanned | **Hors plan** | An expense with no line |
| Description | **Description** | Placeholder: *Ajouter une description* |
| Tag | **Étiquette** | Plural *Étiquettes* |
| Counts for (month) | **Compte pour** | *Compte pour novembre* |
| Account | **Compte** | |
| Account types | **Compte courant**, **Compte épargne**, **Carte titres-restaurant**, **Espèces**, **Prêt** | |
| Default account | **Compte par défaut** | |
| Balance | **Solde** | |
| Correct a balance | **Corriger le solde** | Field: *Solde affiché par ta banque* |
| Loan remaining | **Reste à payer** | *Reste à payer : 3 240 € (fin en mars 2028)* |
| Pot | **Poche** | *Poche Voyage*. Echoes the app's name and the pocket-shaped avatar. |
| Target | **Objectif** | *1 800 € sur 3 000 € (objectif juin)* |
| Set-aside (sinking fund) | **Provision** | *Provision assurance auto : 30 € par mois* |
| Spend from a pot | **Payer avec une poche** | Switch on Add: *Payé avec la poche…* |
| Owed back (pending pot → account) | **À reprendre** | *180 € à reprendre de la poche Voyage* |
| Pending transfer | **Virement à faire** | Action: *C'est fait* (confirms the transfer was made at the bank) |
| Coming months | **Les mois à venir** | Navigation: *À venir* |
| Expected margin | **Marge prévue** | |
| Year grid | **Vue année** | |
| Month close | **Clôture** | Action: *Clôturer [mois]*; state *Clôturé* |
| Leftover | **Reste du mois** | |
| Send leftover to a pot | **Mettre dans une poche** | |
| Carry into next month | **Garder pour [mois suivant]** | |
| Cover from a pot | **Couvrir avec une poche** | |
| Reopen a month | **Rouvrir** | |
| Changed after close | **Modifié après clôture** | *Modifié après clôture : −12 €* |
| Before-Pocket entries | **Avant Pocket** | Setup step title: *Ce qui s'est déjà passé ce mois-ci* |
| Weekly check-in | **Point de la semaine** | |
| Subscriptions view | **Abonnements** | |
| Reports | **Rapports** | |
| Settings | **Réglages** | |
| Setup | **Premiers pas** | |
| Sync | **Synchronisation** | |
| Undo | **Annuler** | |

## Copy library

### Navigation and titles

| Where | French |
|---|---|
| Navigation | *Accueil*, *Activité*, *Plan*, *Comptes* (Android); plus *À venir*, *Rapports*, *Abonnements*, *Réglages* (web) |
| FAB (extended) | *Dépense* (icon `add`). Collapsed FAB: content description *Ajouter une dépense* |
| Home hero label | *Reste à dépenser* |
| Home sections | *Dépenses courantes*, *À venir ce mois-ci*, *Hors plan* |
| Add screen title | none visible; content description *Nouvelle dépense* (or *Nouveau revenu*, *Nouveau virement*) |

### Buttons and actions

| Action | Label |
|---|---|
| Save a new expense | *Enregistrer* (keypad save key shows `check` with this content description) |
| Save edits | *Enregistrer* |
| Cancel a form | *Annuler* |
| Delete | *Supprimer* |
| Undo | *Annuler* |
| Confirm a due item | *Valider* |
| Confirm a pending transfer | *C'est fait* |
| Correct a balance | *Corriger le solde* |
| Move money from another line | *Prendre sur une autre ligne* |
| Close a month | *Clôturer juillet* |
| Start the weekly check-in | *Faire le point* |
| Continue in setup | *Continuer* |
| Skip in setup | *Passer* |
| Finish setup | *Commencer* |
| Export | *Exporter en CSV*, *Exporter en JSON* |
| Retry after an error | *Réessayer* |
| Log in | *Se connecter* |
| Open Add from the web sidebar | *Ajouter* |
| Confirm a date or time picker | *OK* |

### Controls, fields and spoken labels

Icon-only controls always carry one of these as their content description (Android) or `aria-label` (web).

| Where | French |
|---|---|
| Icon buttons | *Retour*, *Fermer*, *Effacer*, *Rechercher*, *Plus d'actions*, *Mois précédent*, *Mois suivant* |
| Activity filter toggle | *Filtrer*; when filters are on, its dot reads *filtres actifs* |
| Web sidebar toggle | *Masquer la barre latérale* / *Afficher la barre latérale* |
| Password field toggle | *Afficher le mot de passe* / *Masquer le mot de passe* |
| Remove a tag chip | *Retirer « courses bio »* |
| Field labels | *Montant*, *Nom*, *Date*, *Mot de passe* (everything else uses the glossary term) |
| Activity search placeholder | *Rechercher une opération* |
| Search result count (announced) | *12 opérations*, *1 opération* |
| Activity filter chips | *Période*, *Ligne*, *Étiquette*, *Compte*, *Type* |
| Date quick choices | *Aujourd'hui*, *Hier*, *Autre date…* |
| Add, last line chip and the sheet it opens | *Autre…* (web: *Autre ligne…*), sheet title *Toutes les lignes* |
| Add, type switch | *Dépense*, *Revenu*, *Virement*; *Remboursement* is a switch in the expense's options |
| Reports segments | *Par mois*, *Par groupe* |
| Settings switch | *Rappel quotidien*; time picker title *Heure du rappel* |
| Loading indicator | *Chargement…* |
| Sync icon | *Pas de connexion* (offline), *3 opérations non envoyées* (failed) |
| Comptes badge | *2 virements à faire*, *1 virement à faire* |
| Web skip link | *Aller au contenu* |
| Web navigation landmark | *Navigation principale* |

Rich tooltips (the ⓘ next to derived numbers):

| Number | Tooltip |
|---|---|
| *par jour* | *Le reste à dépenser divisé par les jours qui restent dans le mois, aujourd'hui compris.* |
| *cette semaine* | *Ce qui reste par jour, multiplié par les jours qui restent cette semaine dans ce mois.* |
| *Marge prévue* | *Revenus prévus moins charges, épargne et dépenses courantes prévues.* |
| *Avant Pocket* | *Ce qui s'est passé ce mois-ci avant Pocket. Compte dans le budget, pas dans les soldes.* |

### Snackbars (confirmations)

| Event | Text | Action |
|---|---|---|
| Expense saved from Activity or anywhere but Home | *Dépense enregistrée* | *Annuler* |
| Expense deleted | *Dépense supprimée* | *Annuler* |
| Line archived | *Ligne archivée* | *Annuler* |
| Due item confirmed | *Électricité validée : 71,20 €* | *Annuler* |
| Transfer confirmed | *Virement noté* | *Annuler* |
| Balance corrected | *Solde corrigé : ajustement de −12,40 €* | *Annuler* |
| Month closed | *Juillet clôturé* | none |
| Saved offline | *Enregistrée sur le téléphone. Envoi dès que possible.* | none |
| Export ready | *Export prêt* | *Ouvrir* |

On Home, saving an expense shows **no snackbar**: the number settling is the confirmation (see [06-motion-haptics.md](06-motion-haptics.md#the-signature-moment-the-number-settles)). An undo is still available from the transaction in *Activité*.

### Overspend and calm states

| State | Copy |
|---|---|
| Line over plan | *20 € de plus que prévu* |
| Weekly line over its week | *8 € de plus cette semaine* |
| Left to spend at zero | *Plus rien à dépenser jusqu'au 4 janvier.* |
| Left to spend negative | *48 € de plus que le plan ce mois-ci.* + action *Prendre sur une autre ligne* |
| Line exactly on plan | *Tout est dépensé* |
| Line unused | *Rien dépensé* |

### Empty states

| Where | Headline | Body / action |
|---|---|---|
| Home before setup | *Prépare ton premier mois* | Button *Commencer* |
| Activity, no operations this month | *Rien ce mois-ci pour l'instant* | Button *Ajouter une dépense* |
| Activity search, no results | *Aucune opération pour « vétérinaire »* | Text button *Effacer la recherche* |
| Plan, no lines in a group | *Aucune ligne dans ce groupe* | Text button *Ajouter une ligne* |
| Accounts, no pots | *Pas encore de poche* | Text *Une poche met de l'argent de côté pour un projet.* + *Créer une poche* |
| Upcoming, nothing left due | *Tout est passé ce mois-ci* | none |
| Subscriptions, none | *Aucun abonnement* | Text *Coche « Abonnement » sur une charge pour la voir ici.* |
| Reports, first month | *Les rapports apparaissent après ton premier mois clôturé* | none |

### Errors

| Situation | Copy |
|---|---|
| Amount missing on save | Field state + *Indique un montant* |
| Amount zero | *Le montant doit être supérieur à 0* |
| Name missing | *Donne un nom à cette ligne* |
| Day out of range | *Choisis un jour entre 1 et 31* |
| End before start | *La fin doit être après le début* |
| Offline (web) | Banner *Pas de connexion. Les modifications ne sont pas enregistrées.* |
| Offline (Android, logging) | No error: queued, see snackbar above |
| Sync failed after retries | *3 opérations n'ont pas pu être envoyées.* Action *Réessayer* |
| Session expired | *Ta session a expiré. Reconnecte-toi.* |
| Wrong password | *Mot de passe incorrect* |
| Server unreachable | *Le serveur ne répond pas. Réessaie dans un moment.* |
| Pot doesn't hold enough | *La poche Voyage contient 120 €. Les 60 € restants comptent dans ce mois.* (information, not an error) |

### Confirmation dialogs

Title is the question, body says the consequence, buttons are verbs.

| Action | Title | Body | Buttons |
|---|---|---|---|
| Delete a line with history | *Supprimer « Courses » ?* | *Ses 46 opérations passeront hors plan. Pour garder l'historique, archive-la plutôt.* | *Archiver*, *Supprimer* (error color text), *Annuler* |
| Delete an account | *Supprimer « Livret A » ?* | *Possible seulement s'il n'a aucune opération. Sinon, archive-le.* | *Supprimer*, *Annuler* |
| Reopen a closed month | *Rouvrir juillet ?* | *Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.* | *Rouvrir*, *Annuler* |
| Leave with unsaved changes | *Abandonner les modifications ?* | none | *Abandonner*, *Continuer l'édition* |
| Log out with unsent operations | *2 opérations ne sont pas encore envoyées* | *Si tu te déconnectes maintenant, elles seront perdues.* | *Se déconnecter quand même*, *Annuler* |

### Notifications (Android, local)

| Notification | Title | Text | Tap opens |
|---|---|---|---|
| Daily log reminder (only if nothing logged today) | *Une dépense aujourd'hui ?* | *Note-la en 5 secondes.* | Add |
| Weekly check-in | *Le point de la semaine* | *142 € dépensés cette semaine. 3 dépenses hors plan à ranger.* | Weekly check-in |
| Month close | *Novembre est terminé* | *Clôture-le en 10 secondes.* | Month close |
| Due item today (no separate notification in v1) | n/a | n/a | n/a |

Notification channels (Android settings): *Rappels* (daily and weekly) and *Clôture du mois*. Small icon: the pocket glyph, monochrome.

### Quick-add shortcut (launcher long-press)

- Shortcut label: *Dépense* (short), *Ajouter une dépense* (long).
- Icon: `add` on *Encre* in the launcher's shortcut circle.

### Flow copy

Strings used by [patterns.md](patterns.md), grouped by flow. Bracketed parts are filled in at runtime.

#### Forms

| Where | French |
|---|---|
| Optional field label suffix | *(facultatif)*, e.g. *Description (facultatif)* |
| Expand optional fields | *Plus d'options* |
| Planned amount field label | *Montant prévu* |
| Real amount field label (Valider) | *Montant réel* |
| Planned reminder under a real field | *Prévu : [montant]* |
| Too many decimals | *Deux chiffres après la virgule au maximum* |
| Amount too large | *Montant trop élevé* |
| Transfer with same account twice | *Choisis deux comptes différents* |
| Transfer fields | *De*, *Vers* |
| Errors to fix on submit (announcement) | *[n] champs à corriger* |
| Saving state (announcement) | *Enregistrement…* |
| Section failed to load | *Impossible de charger cette partie.* |
| Feature needs connection (Android) | *Disponible en ligne* |
| Multi-select apply | *Appliquer* |
| Back a step | *Retour* |
| Finish a page | *Terminé* |

#### Add and transactions

| Where | French |
|---|---|
| No line selected on Add | *Hors plan* (existing term, now also a label on Add) |
| Content description, refund | *Nouveau remboursement* |
| Paid from a pot option, set | *Payé avec la poche [nom]* |
| Keypad long-press action | *Tout effacer* |
| Income saved | *Revenu enregistré* |
| Transfer saved | *Virement enregistré* |
| Refund saved | *Remboursement enregistré* |
| Non-expense deleted | *Opération supprimée* |
| Closed-month edit note | *[Mois] est clôturé. La différence sera reportée sur [mois courant].* |
| Carried entry row | *Report de [mois]* |
| Skip an occurrence (action) | *Pas ce mois-ci* |
| Skip snackbar | *[Ligne] : pas ce mois-ci* |
| Auto-logged, screen reader | *enregistrée automatiquement* |

#### Offline and sync

| Where | French |
|---|---|
| Pending marker | *Pas encore envoyée* |
| Failed marker | *Pas envoyée* |
| Sync status, offline | *Pas de connexion* |
| Sync status, offline with queue | *Pas de connexion, [n] opérations pas encore envoyées* |
| Conflict note | *Modifiée ailleurs, puis remplacée par cette version.* |
| Line deleted meanwhile | *Sa ligne a été supprimée entre-temps.* |
| Offline search scope | *Pas de connexion : recherche sur les 13 derniers mois.* |

#### Confirmations and snackbars

| Where | French |
|---|---|
| Account archived | *Compte archivé* |
| Line deleted | *Ligne supprimée* |
| Group deleted | *Groupe supprimé* |
| Group can't be deleted | *Déplace ou supprime ses lignes d'abord.* |
| Pot deleted | *Poche supprimée* |
| Pot can't be deleted | *Vide la poche d'abord.* |
| Tag deleted | *Étiquette supprimée* |
| Override removed | *Montant de [mois] retiré* |
| Start day dialog | *Changer le début du mois ?* / *[mois courant] garde ses dates. [mois suivant] ira du [date] au [date], puis chaque mois commencera le [jour].* / *Changer*, *Annuler* |
| Archived sections | *Archivées* (lines), *Archivés* (accounts) |

#### Search

| Where | French |
|---|---|
| Filter chips | *Période*, *Ligne*, *Étiquette*, *Compte*, *Type* |
| Period quick choices | *Ce mois-ci*, *Mois dernier*, *Cette année*, *Tout* |
| Clear filters | *Effacer les filtres* |
| Results summary | *[n] opérations, [montant] au total* / *[n] opérations, [montant] de dépenses* |
| No results, filters only | *Aucune opération avec ces filtres* |

#### Pickers and months

| Where | French |
|---|---|
| New group from a picker | *Nouveau groupe* |
| Day 29 to 31 helper | *Les mois plus courts : le dernier jour.* |
| Back to current month | *Ce mois-ci* (button); spoken and in the month menu: *Revenir à ce mois-ci* |
| Future month note | *Mois à venir : seulement le plan.* |
| Change scope | *Changer pour tous les mois* (pairs with the existing *Changer pour ce mois seulement*) |
| Column header | *Prévu* (pairs with the existing *Réel*) |

#### Overspending and moving money

| Where | French |
|---|---|
| Sheet title | *Prendre sur une autre ligne* (future month: *Prendre sur une autre ligne en janvier*) |
| Source room | *105 € disponibles* (savings: *29,17 € prévus*) |
| Spending section and its helper | *Dépenses courantes* / *Ne change pas le reste à dépenser.* |
| Savings section and its helper | *Épargne pas encore versée* / *Augmente le reste à dépenser d'autant.* |
| Button | *Prendre 20 € sur Cadeaux* |
| Snackbar | *20 € pris sur Cadeaux pour Sorties* + *Annuler* |
| No source with room | *Aucune ligne n'a de reste ce mois-ci.* |
| Negative hero, no savings left to shift | *Aucune épargne à décaler ce mois-ci. Tu choisiras quoi faire du reste à la clôture.* |

#### Pots

| Where | French |
|---|---|
| Pot transfer above available | *La poche [nom] contient [montant].* |
| Comptes section | *Virements à faire* |
| Pending transfer row | *De la poche [nom] vers [compte]* / *De [compte] vers la poche [nom]* |

#### Month close

| Where | French |
|---|---|
| Waiting for an older close | *Clôture d'abord [mois].* |
| Step indicator | *Étape [n] sur [total]* |
| Step 1 title | *Toujours à valider* |
| Step 1 body | *Ces éléments comptent encore au montant prévu.* |
| Step 1, continuing with items left | *Les [n] éléments restants ne seront pas comptés.* |
| Under plan, close row | *[montant] de moins que prévu* |
| Rollover carry | *Report : [+/−montant] sur [mois]* |
| Leftover explanation | *Reste à dépenser au [date], moins les reports.* |
| Part kept | *Gardé pour [mois] : [montant]* |
| Zero leftover | *Rien à reporter.* |
| No choice made | *Choisis quoi faire du reste* |
| Close snackbar with transfer | *[Mois] clôturé. Virement à faire : [montant] vers la poche [nom].* |
| Queued operations during close | *[n] opérations pas encore envoyées seront comptées à l'envoi.* |
| Weekly check-in mention | *[Mois] modifié après clôture : [montant] reportés sur [mois].* |
| Re-close after a done transfer | *Déjà mis dans la poche [nom] : [montant]* |

#### Weekly check-in

| Where | French |
|---|---|
| Sections | *Cette semaine*, *Hors plan à ranger*, *La semaine prochaine*, *Solde du [compte]* (e.g. *Solde du compte courant*) |
| Line chip on an unplanned row | *Choisir une ligne* |
| Assigned snackbar | *Rangée dans [ligne]* |

#### Setup

| Step | Title | Help and other strings |
|---|---|---|
| 1 | *Quand commence ton mois ?* | *Le jour où ta paie arrive, en général.*, *Ton mois de [mois] ira du [date] au [date].* |
| 2 | *Tes comptes aujourd'hui* | *Le solde affiché par ta banque maintenant. Pas besoin d'historique.*, *Ajouter un compte*, *Solde aujourd'hui* |
| 3 | *Tes poches* | *Elle vit dans un compte épargne.*, *Non attribué : [montant]* |
| 4 | *Tes groupes* | *Coche ceux qui te servent. Tu pourras en ajouter d'autres.*, *Ajouter un groupe* |
| 5 | *Ton plan* | *Ce que tu prévois chaque mois : paie, loyer, courses…*, *Ajouter la mensualité du prêt [nom]*, *Ajoute au moins un revenu* |
| 6 | *Ce qui s'est déjà passé ce mois-ci* | *Tes soldes d'aujourd'hui en tiennent déjà compte.*, *Coche ce qui est passé depuis le [date].*, *Déjà passé*, *Déjà dépensé au quotidien*, *Détailler par ligne* |

#### Notifications, login, export, web

| Where | French |
|---|---|
| Permission explanation | *Des rappels ?* / *Un rappel le soir si tu n'as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages.* / *Activer les rappels*, *Pas maintenant* |
| Permission denied | *Les notifications sont désactivées pour Pocket.* / *Ouvrir les réglages* |
| Rate limit | *Trop d'essais. Réessaie dans une minute.* |
| Log out | *Se déconnecter* |
| Settings section | *Mes données* |
| Export progress | *Préparation de l'export…* |
| Export missing queued operations | *[n] opérations pas encore envoyées ne sont pas dans l'export.* |
| List-detail regions (screen reader) | *Liste*, *Détail* |

### Component copy

Strings used inside [components/pocket-components.md](components/pocket-components.md). `{…}` is filled in at runtime.

#### Rows and progress

| French | Where |
|---|---|
| *sur {montant}* | second amount in a pair (*sur 60 €*) |
| *Cette semaine* | weekly line label |
| *{réel} sur {prévu} ce mois-ci* | weekly line, month line |
| *{n} dépenses* | Hors plan row |
| *Rien de prévu ce mois-ci* | zero-plan line |
| *dont {montant} reportés de {mois}* | rollover line meta |
| *{montant} en moins, reportés de {mois}* | negative carry |
| *Prélevé le {jour} {mois court}*, *Reçu le {jour} {mois court}*, *Versé le {jour} {mois court}* | settled dated line |
| *Prévu le {jour}, à valider* | due date passed |
| *Le {jour}, à valider* | à valider, not yet due |
| *À valider, aujourd'hui* | due today |
| *Aujourd'hui*, *Hier*, *Avant-hier* | day headers, date chip |

#### Add

| French | Where |
|---|---|
| *Montant maximum : 99 999,99 €* | keypad helper |
| *virgule*, *double zéro*, *effacer*, *tout effacer* | keypad spoken labels |
| *Montant : {montant}*, *Montant : aucun* | amount entry spoken label |
| *Hors plan si aucune ligne n'est choisie* | line picker caption |
| *Rechercher une ligne* | line picker search placeholder |
| *Aucune ligne pour « {recherche} »* | line picker empty search |
| *{n} lignes* | spoken search result count |
| *Ligne* | line picker group label |
| *Ajouter une étiquette* | tags field placeholder |
| *Solde négatif* | balance correction switch |

#### Pots, accounts, loans, transfers

| French | Where |
|---|---|
| *{montant} par mois*, *{montant} par an* | pot tile, loans, subscriptions |
| *à ce rythme {montant} en {mois}* | pot projection |
| *à ce rythme objectif atteint en {mois}* | pot projection, ahead |
| *Objectif atteint* | pot tile |
| *({montant} sur {montant}) (prélevé en {mois})* pattern: *116,68 € sur 350 € (prélevé en juillet)* | provision tile |
| *Voir le virement à faire* | pot tile action |
| *Par défaut* | account badge |
| *{n} poches* | savings account meta |
| *Plus d'actions pour {nom}* | overflow menu label |
| *fin en {mois année}* (as a standalone segment) | loan meta |
| *{n} paiements restants* | loan with unknown start |
| *Dernier paiement en {mois}* | loan, instalment |
| *Remboursé* | paid-off loan |
| *Terminé en {mois}* | finished instalment |
| *Déjà payé* | instalment |
| *De la poche {nom} vers le compte courant*, *Du compte courant vers la poche {nom}* | pending transfer direction |
| *Depuis le {jour} {mois court}* | pending transfer age |

#### Months, sync, ahead, grid

| French | Where |
|---|---|
| *Choisir un mois* | month switcher hint |
| *en cours*, *mois en cours* | spoken month state |
| *Statut de synchro* | web sidebar (in 04-layout) |
| *Synchronisation…* | sync icon label (in 06-motion-haptics) |
| *Pas encore envoyées* | sync sheet title (rows say *Pas encore envoyée*) |
| *Le plan dépasse les revenus de {montant}.* | negative margin (from 08-data-viz) |
| *{pot} atteint {montant}*, *{nom} terminé* | projection chips (from 08-data-viz) |
| *Revenus {montant}*, *Sorties prévues {montant}* (also spoken) | coming month row |
| *Montants en €, arrondis à l'euro* | year grid caption |

#### Month close and moving money

| French | Where |
|---|---|
| *{montant} de moins que prévu* | close line row |
| *Comme prévu* | close line row |
| *{montant} reportés en {mois}* | rollover at close |
| *{montant} en moins en {mois}* | overspent rollover at close |
| *Différence* | close table column (web) |
| *Que faire des {montant} ?* | leftover choice title |
| *Un virement à faire du compte courant vers la poche.* | leftover option |
| *Un virement à faire de la poche vers le compte courant.* | leftover option |
| *{montant} de plus à dépenser en {mois}.* | keep, positive |
| *{montant} de moins à dépenser en {mois}.* | keep, negative |
| *La poche {nom} contient {montant}. Les {montant} restants seront gardés pour {mois}.* | cover with a short pot |
| *Choisis d'abord quoi faire du reste* | disabled close button hint |

#### Schedules, subscriptions, setup

| French | Where |
|---|---|
| *versé le {jour}* | schedule summary, savings |
| *en {mois}*, *en janvier, avril, juillet et octobre* | schedule summary months |
| *à partir de {mois}*, *jusqu'à {mois}*, *de {mois} à {mois}* | schedule bounds |
| *le 1er* | day 1 |
| *{n} abonnements* | subscription totals |
| *({montant} par mois)* | non-monthly subscription |
| *Calculé sur les 12 prochains mois* | subscription totals note |
| *Début du mois*, *Comptes*, *Poches*, *Groupes*, *Lignes* | setup step names |
| *Étape passée : {nom}* | setup spoken summary |
| *Reprendre les premiers pas* | Home empty state (also in home.md) |

### Screen copy

Strings used by the [screen specs](screens/README.md), by kind. Bracketed parts are filled in at runtime; each screen file shows them in context.

#### Navigation, titles and section headings

*Connexion*, *Connexion à Pocket*, *Lignes*, *Poches*, *Prêts*, *Virements à faire*, *Comptes archivés*, *Lignes archivées*, *Historique*, *Paiements*, *Dans ce compte*, *Alimentée par*, *Sert à payer*, *Montants différents*, *Novembre en chiffres*, *Clôture de [mois]*, *Récapitulatif*, *À régler avant de clôturer*, *Où va ce reste ?*, *Hors plan à ranger*, *La semaine prochaine*, *Solde du compte courant*, *Cette semaine*, *Ce mois-ci*, *Dépenses par groupe*, *Entrées, dépenses et épargne par mois*, *Tous les mois*, *Moins souvent*, *Budget*, *Rappels*, *Données*, *Compte*, *Revenus et charges*, *Déjà dépensé au quotidien*, *D'où vient ce chiffre*, *Plan de [mois]*, *Les mois à venir* (title), *Début du mois*, *Déjà passé*.

#### Buttons and actions

*Se connecter*, *Se déconnecter*, *Clôturer*, *Voir*, *Ajouter*, *Créer*, *Corriger*, *Changer*, *Autoriser*, *Terminer*, *Fermer*, *Modifier*, *Déplacer*, *Monter*, *Descendre*, *Nouvelle ligne*, *Nouveau groupe*, *Ajouter un compte*, *Ajouter un prêt*, *Modifier la ligne*, *Modifier le groupe*, *Archiver la ligne*, *Supprimer la ligne*, *Archiver le groupe*, *Archiver le prêt*, *Changer pour un mois*, *Mettre de côté chaque mois*, *Payer avec cette poche*, *Changer l'épargne*, *Corriger le reste à payer*, *Modifier la mensualité*, *C'est le même solde*, *Pas ce mois-ci*, *Enregistrer et ajouter*, *Enregistrer les modifications*, *Reprendre les premiers pas*, *Terminer plus tard*, *Passer* (exists), *Effacer les filtres*, *Revenir à ce mois-ci*, *Voir le détail*, *Voir la clôture*, *Voir les mois à venir*, *Voir le plan de [mois]*, *Voir la projection*, *Voir la vue année*, *Voir les opérations*, *Voir les rapports*, *Voir dans les rapports*, *Voir tous les abonnements*, *Détailler par ligne*, *Plus d'options*, *Autre…*, *Autre ligne…*, *Ajouter une étiquette*, *Exporter toutes tes données*, *Réorganiser les groupes*, *Afficher le mot de passe*, *Masquer le mot de passe*.

#### Field labels and options

*Mot de passe*, *Identifiant* (only if the login method needs it), *Nom*, *Genre*, *Montant*, *Montant total*, *Icône*, *Couleur*, *Ligne*, *Compte*, *Type*, *De*, *Vers*, *Vers la poche*, *Dans le compte*, *Poche*, *Solde aujourd'hui*, *Solde dans Pocket*, *Mensualité*, *Fin*, *Restants*, *Viré le*, *du mois*, *Sans fin*, *Premier mois*, *Mois*, *Premier paiement*, *Nombre de mois*, *Chaque paiement*, *Payé avec une poche*, *Pour quelle charge ?*, *À mettre de côté*, *depuis*, *Reste à payer affiché par ta banque*, *Le 1er du mois*, *Le [jour]*, *Un autre jour*, *Rappel du soir*, *Point de la semaine* (setting row), *Clôture du mois* (setting row), *Aujourd'hui*, *Hier*, *Avant-hier*, *6 mois*, *12 mois*, *Rechercher une opération*, *[Filtre] : [valeur]*.

#### Figures and summaries

*Revenus attendus*, *Charges et épargne*, *Déjà dépensé*, *Dont avant Pocket*, *Reporté de [mois]*, *[montant] pour [n] jours*, *[n] jours restants cette semaine*, *[montant] sur [montant] ce mois-ci*, *[n] dépenses*, *[n] opérations, [montant]*, *Revenus prévus*, *Sorties prévues*, *Charges prévues*, *Épargne prévue*, *Marge prévue en [mois]*, *[montant] d'habitude*, *[montant] d'habitude, [montant] en [mois]*, *[montant] par semaine en [mois]*, *[montant] chaque semaine, soit [montant] en [mois]*, *[montant] tous les ans en [mois], payé par la provision*, *[montant] par mois*, *[montant] par an*, *[montant] par mois, fin en [mois année]*, *[n] poches*, *[n] paiements*, *[n] paiements : [n] de [montant] puis [montant], de [mois] à [mois année]*, *Payé [montant], reste [montant]*, *Par défaut*, *Non attribué*, *[compte] : [montant], dont [montant] non attribués*, *Le [jour]*, *Le [jour], prochain : [date]*, *Tous les ans, en [mois]*, *Jusqu'à [mois année]*, *À partir de [mois]*, *En bonne voie : [montant] par mois jusqu'en [mois]*, *Pour [mois], il faudrait [montant] par mois*, *Objectif de [mois] dépassé de [montant]*, *Il manquait [montant] en [mois]*, *Objectif atteint*, *Objectif [poche] atteint*, *Remboursé*, *Ajustement de [montant]*, *Ne compte pas dans le budget.*, *Vérifié le [date]*, *Solde vérifié*, *[montant] dépensés cette semaine.*, *dépensés du [jour] au [jour]*, *Reste à dépenser en [mois]*, *Reste à dépenser aujourd'hui*, *[montant] par jour jusqu'au [date]*, *[montant] de moins*, *[montant] reportés sur [mois]*, *[montant] restaient le [date], moins [montant] reportés sur [ligne].*, *Ajoute [montant] au reste à dépenser de [mois].*, *Retire [montant] du reste à dépenser de [mois].*, *[montant] de plus que le plan en [mois].*, *[montant] à mettre dans la poche [poche]*, *[poche] : [montant] sur [montant]*, *Mis dans la poche [poche]*, *Gardé pour [mois]*, *Clôturé, envoyé à la poche [poche]*, *Clôturé, gardé pour [mois]*, *Clôturé le [date]*, *[mois], clôturé*, *[mois], à clôturer*, *en cours*, *à clôturer*, *[montant] sur [montant] prévus, hors plan compris*, *Calculés à partir du plan.*, *Ce mois-ci : [ligne] [montant]*, *Assurance auto payée par la provision* (pattern: *[ligne] payée par la provision*), *Dernier paiement du [prêt]*, *Au rythme actuel, le prêt finirait en [mois année].*, *Synchronisé à [heure]*, *Serveur : [hôte]*, *À [heure], si rien n'est noté*, *[Jour] à [heure]*, *Le lendemain de la fin du mois*, *Le [jour] ([plage])*.

#### Operation details and meta

*Virement vers [poche]*, *Virement depuis [compte]*, *Payée avec la poche [poche]*, *Épargne : [ligne], [mois]*, *Enregistrée toute seule le [date]*, *Ajoutée le [date] à [heure]*, *Ajoutée après clôture*, *Pas encore envoyée*, *Pas envoyée*, *Créé par la clôture de [mois]*, *Rangée dans [ligne]*, *Ranger dans*, *Fait [jour] à [heure]*, *Étape [n] sur [n]*, *[n] sur [n]*.

#### Sentences, hints and empty states

*Hors plan si aucune ligne n'est choisie*, *Aucune ligne pour l'instant. La dépense sera hors plan.*, *Aucune dépense courante prévue.*, *Ton plan est vide*, *Rien de prévu pour l'instant*, *Rien dépensé cette semaine.*, *Rien à ranger cette semaine.*, *Rien de prévu la semaine prochaine.*, *Rien à répartir ce mois-ci.*, *Donne-leur une ligne si tu veux.*, *Un virement à faire sera créé.*, *Un virement à faire sera créé depuis la poche.*, *Le mois sera verrouillé. Tu pourras le rouvrir si besoin.*, *Choisis où va le reste.*, *Crée d'abord une poche*, *Inclut ce qui s'est passé avant Pocket.*, *[mois] est clôturé. Cette dépense y sera ajoutée et la différence reportée sur [mois].*, *[mois] est clôturé. Une modification sera reportée sur [mois].*, *[mois] est clôturé : ses montants ne changeront pas.*, *[mois] est terminé.*, *Clôture d'abord [mois].*, *[mois] se termine le [date].*, *[n] lignes ne commencent qu'en [mois]*, *Le plan dépasse les revenus prévus de [montant].*, *La provision ne couvre que [montant] de [ligne]. Les [montant] restants comptent dans [mois].*, *La dépense comptera dans le budget de [mois].*, *La poche est vide*, *Ajoute d'abord un compte épargne pour créer une poche.*, *Sans revenu prévu, le reste à dépenser sera négatif.*, *Une charge devient un abonnement avec le réglage « Abonnement ».*, *La vue année se lit mieux sur un grand écran.*, *Les rappels se règlent dans l'appli Android.*, *Les notifications sont désactivées pour Pocket.*, *Du [jour] au [jour] [mois] en [mois], du [jour] au [jour] en [mois].*, *Depuis tes premiers pas, [jour].*, *[n] opérations attendent d'être envoyées.*, *[n] virements à faire*, *Pocket crée :* (set-aside summary), *Pour être prêt en [mois] : [montant] par mois pendant [n] mois*, *Calcul du mois…*, *Préparation de l'export…*.

#### Errors and offline

*Indique ton mot de passe*, *Trop d'essais. Réessaie dans [n] minutes.*, *Pas de connexion. Connecte-toi une fois en ligne.*, *Pas de connexion. Les premiers pas se font en ligne.*, *Pas de connexion. Le plan se modifie en ligne.*, *Pas de connexion. La clôture se fera en ligne.*, *Disponible en ligne*, *Les poches dépassent le solde du [compte] de [montant].*, *L'export n'a pas abouti.*

#### Dialogs

*Archiver « [groupe] » et ses [n] lignes ?*; *Changer le début du mois ?* (copy under Flow copy, Confirmations).

#### Snackbars

*Virement enregistré*, *Revenu enregistré*, *Opération modifiée* (all with *Annuler*), *Compte archivé* (with *Annuler*).

#### Screen titles and content descriptions

*Modifier la dépense*, *Modifier le revenu*, *Modifier le virement*, *Montant*, keypad keys *virgule*, *double zéro*, *effacer*, *tout effacer*.

#### Notification text variant

*[montant] dépensés cette semaine. [n] dépenses hors plan à ranger.* (the existing example with variables).

## Writing checklist

Before a string ships:

1. Is it the glossary term?
2. Does it lead with the number or the action?
3. Would it read the same to someone who just overspent? (No judgment.)
4. Is it under 60 characters for a snackbar, 40 for a button?
5. Are French typography rules applied (no-break spaces, `’`, `…`)?
