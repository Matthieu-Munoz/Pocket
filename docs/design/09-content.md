# 9. Content: voice, vocabulary and copy

The UI is in French (spec). These docs are in English; every UI string below is given in French with its meaning. When a component or screen spec shows a label, it must come from this file. If a needed string isn't here, add it here first.

Strings are shown here with plain spaces so the tables stay readable. The UI writes the typographic spaces of [03-typography.md](03-typography.md#french-typography-details): a no-break space (U+00A0) before `:` and `€`, a narrow no-break space (U+202F) before `;`, `!` and `?`, inside `« »` and as the thousands separator. Code writes the real characters, with `NBSP` and `NARROW_NBSP` from `@pocket/shared` or the literal characters, never a plain space in those places.

## Voice

Pocket talks like a calm, precise friend who's good with money: short sentences, plain words, numbers first.

| Pocket sounds                                          | Not                                                               |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| _Il reste 785,65 € jusqu’au 4 janvier._                | _Félicitations ! Vous gérez super bien votre budget 🎉_           |
| _Sorties : 20 € de plus que prévu._                    | _Attention, budget dépassé !_                                     |
| _Pas de connexion. La dépense sera envoyée plus tard._ | _Erreur réseau (code 503)._                                       |
| _Supprimer cette dépense ?_                            | _Êtes-vous sûr de vouloir supprimer définitivement cet élément ?_ |

Rules:

- **Tutoiement** (_tu_) everywhere, as decided in [01-direction.md](01-direction.md#design-decisions-log) (D11). Address the user only when it helps; most labels don't need a pronoun.
- **Numbers first.** _30,21 € par jour_, not _Votre budget quotidien est de 30,21 €_.
- **No exclamation marks.** No emoji in UI copy.
- **No guilt, no praise.** Describe, don't judge. No _bravo_, _attention_, _oups_.
- **Errors say what happened and what to do**, in the interface's voice. They don't apologise (_Désolé…_) and are never vague.
- **Empty states invite one action**, in one sentence.
- **One name per thing, everywhere.** The button _Clôturer juillet_ leads to a snackbar _Juillet clôturé_. Use the glossary terms exactly.
- **Sentence case**, French typography (see [03-typography.md](03-typography.md#french-typography-details)).

## Glossary

The French UI term for every concept in [../spec/02-concepts.md](../spec/02-concepts.md). Code keeps the English names.

| Concept (code)                    | UI term                                                                                    | Notes                                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Left to spend                     | **Reste à dépenser**                                                                       | The home number. Never shortened to _Reste_.                                                                                          |
| Per day                           | **par jour**                                                                               | _30,21 € par jour_                                                                                                                    |
| Left this week                    | **cette semaine**                                                                          | _120,86 € cette semaine_                                                                                                              |
| Budget month                      | **mois**                                                                                   | With its dates when they aren't the calendar month: _Décembre_, _5 déc. → 4 janv._ (spoken _du 5 décembre au 4 janvier_)              |
| Week                              | **semaine**                                                                                | Monday to Sunday                                                                                                                      |
| Group                             | **Groupe**                                                                                 |                                                                                                                                       |
| Line                              | **Ligne**                                                                                  | _Une ligne du plan._ Never _poste_ or _catégorie_.                                                                                    |
| Line kinds                        | **Revenu**, **Charge**, **Dépense courante**, **Épargne**                                  | Plural section titles: _Revenus_, _Charges_, _Dépenses courantes_, _Épargne_                                                          |
| Plan                              | **Plan**                                                                                   | Verb: _prévoir_                                                                                                                       |
| Planned                           | **prévu**                                                                                  | _140 € prévus_                                                                                                                        |
| Actual                            | **réel**                                                                                   | Column header _Réel_; in sentences use the amount alone                                                                               |
| Schedule / frequency              | **Fréquence**; a weekly line's day: **Jour** (_Pas de jour fixe_, _Lundi_ … _Dimanche_)    | Options: _Tous les mois_, _Chaque semaine_, _Tous les 2 mois_, _Tous les 3 mois_, _Tous les 6 mois_, _Tous les ans_, _Une seule fois_ |
| Due day (bill)                    | **Prélevé le**                                                                             | _Prélevé le 5_                                                                                                                        |
| Due day (income)                  | **Reçu le**                                                                                | _Reçu le 5_                                                                                                                           |
| Due day (savings)                 | **Versé le**                                                                               | _Versé le 5_; the schedule summary and the settled meta use the same verb (_versé le 5_, _Versé le 5 déc._)                           |
| Start / end month                 | **À partir de** / **Jusqu’à**                                                              |                                                                                                                                       |
| Month override                    | **Montant différent pour [mois]**                                                          | Action: _Changer pour ce mois seulement_                                                                                              |
| Automatic flag                    | **Automatique**                                                                            | Helper: _Enregistré tout seul le jour prévu._                                                                                         |
| Due (automatic off)               | **À valider**                                                                              | Action: _Valider_                                                                                                                     |
| Subscription flag                 | **Abonnement**                                                                             |                                                                                                                                       |
| Rollover                          | **Report**                                                                                 | Switch label: _Reporter le reste au mois suivant_                                                                                     |
| Archived                          | **Archivée** (line), **Archivé** (account)                                                 | Action: _Archiver_, _Désarchiver_                                                                                                     |
| Instalment purchase               | **Paiement en plusieurs fois**                                                             | _Ordinateur : 2 paiements sur 4_                                                                                                      |
| Transaction                       | **Opération**                                                                              | List screen is _Activité_                                                                                                             |
| Expense                           | **Dépense**                                                                                |                                                                                                                                       |
| Income                            | **Revenu**                                                                                 |                                                                                                                                       |
| Refund                            | **Remboursement**                                                                          |                                                                                                                                       |
| Transfer                          | **Virement**                                                                               |                                                                                                                                       |
| Adjustment                        | **Ajustement**                                                                             | _Ajustement de solde_                                                                                                                 |
| Unplanned                         | **Hors plan**                                                                              | An expense with no line. One with its own name is titled by it (_Pharmacie_), with _Hors plan_ under it                               |
| Description                       | **Description**                                                                            | Placeholder: _Ajouter une description_                                                                                                |
| Tag                               | **Étiquette**                                                                              | Plural _Étiquettes_                                                                                                                   |
| Counts for (month)                | **Compte pour**                                                                            | _Compte pour novembre_                                                                                                                |
| Account                           | **Compte**                                                                                 |                                                                                                                                       |
| Account types                     | **Compte courant**, **Compte épargne**, **Carte titres-restaurant**, **Espèces**, **Prêt** |                                                                                                                                       |
| Default account                   | **Compte par défaut**                                                                      |                                                                                                                                       |
| Balance                           | **Solde**                                                                                  |                                                                                                                                       |
| Correct a balance                 | **Corriger le solde**                                                                      | Field: _Solde affiché par ta banque_                                                                                                  |
| Loan remaining                    | **Reste à payer**                                                                          | _Reste à payer : 3 240 € (fin en mars 2028)_                                                                                          |
| Pot                               | **Poche**                                                                                  | _Poche Voyage_. Echoes the app's name and the pocket-shaped avatar.                                                                   |
| Target                            | **Objectif**                                                                               | _1 800,00 € sur 3 000 € (objectif juin)_                                                                                              |
| Set-aside (sinking fund)          | **Provision**                                                                              | _Provision assurance auto : 29,17 € par mois_                                                                                         |
| Spend from a pot                  | **Payer avec une poche**                                                                   | Switch on Add: _Payé avec la poche…_                                                                                                  |
| Owed back (pending pot → account) | **À reprendre**                                                                            | _180 € à reprendre de la poche Voyage_                                                                                                |
| Pending transfer                  | **Virement à faire**                                                                       | Actions: _C’est fait_ (confirms the transfer was made at the bank), _Ignorer_ (it won't be made; the money stays where it is)         |
| Coming months                     | **Les mois à venir**                                                                       | Navigation: _À venir_                                                                                                                 |
| Expected margin                   | **Marge prévue**                                                                           |                                                                                                                                       |
| Year grid                         | **Vue année**                                                                              |                                                                                                                                       |
| Month close                       | **Clôture**                                                                                | Action: _Clôturer [mois]_; state _Clôturé_                                                                                            |
| Leftover                          | **Reste du mois**                                                                          |                                                                                                                                       |
| Year grid totals row              | **Fin du mois**                                                                            | Reste du mois, Reste à dépenser or Marge prévue depending on the month; the tooltip says which                                        |
| Planned outgoings                 | **Dépenses prévues**                                                                       | Bills, savings and spending planned for a month (Plan summary, coming months). Not _Sorties_, which is a group                        |
| Send leftover to a pot            | **Mettre dans une poche**                                                                  |                                                                                                                                       |
| Carry into next month             | **Garder pour [mois suivant]**                                                             |                                                                                                                                       |
| Cover from a pot                  | **Couvrir avec une poche**                                                                 |                                                                                                                                       |
| Reopen a month                    | **Rouvrir**                                                                                |                                                                                                                                       |
| Changed after close               | **Modifié après clôture**                                                                  | _Modifié après clôture : −12 €_                                                                                                       |
| Before-Pocket entries             | **Avant Pocket**                                                                           | Setup step title: _Ce qui s’est déjà passé ce mois-ci_                                                                                |
| Weekly check-in                   | **Point de la semaine**                                                                    |                                                                                                                                       |
| Subscriptions view                | **Abonnements**                                                                            |                                                                                                                                       |
| Reports                           | **Rapports**                                                                               |                                                                                                                                       |
| Settings                          | **Réglages**                                                                               |                                                                                                                                       |
| Setup                             | **Premiers pas**                                                                           |                                                                                                                                       |
| Sync                              | **Synchronisation**                                                                        | Also the web sidebar item's label. Never _synchro_ or _statut de synchro_.                                                            |
| Undo                              | **Annuler**                                                                                |                                                                                                                                       |

## Copy library

### Navigation and titles

| Where            | French                                                                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Navigation       | _Accueil_, _Activité_, _Plan_, _Comptes_ (Android, web compact: the dock shows the selected tab's label; the other tabs are named with theirs, spoken and as a tooltip); plus _À venir_, _Rapports_, _Abonnements_, _Réglages_, _App Android_ (web) |
| Add button       | Icon `add` only (sidebar _Ajouter_). Always the content description and tooltip _Ajouter une dépense_; it is never extended (D38)                                                                                                                   |
| Comptes subtitle | _Soldes au [date courte]_ (_Soldes au 10 déc._), followed by _· hors ligne_ while offline                                                                                                                                                           |
| Home hero label  | _Reste à dépenser_                                                                                                                                                                                                                                  |
| Home sections    | _Dépenses courantes_, _À venir ce mois-ci_, _Hors plan_                                                                                                                                                                                             |
| Add screen title | none visible; content description _Nouvelle dépense_ (or _Nouveau revenu_, _Nouveau virement_)                                                                                                                                                      |

### Buttons and actions

| Action                              | Label                                                                       |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Save a new expense                  | _Enregistrer_ (keypad save key shows `check` with this content description) |
| Save edits                          | _Enregistrer_                                                               |
| Cancel a form                       | _Annuler_                                                                   |
| Delete                              | _Supprimer_                                                                 |
| Undo                                | _Annuler_                                                                   |
| Confirm a due item                  | _Valider_                                                                   |
| Confirm a pending transfer          | _C’est fait_                                                                |
| Ignore a pending transfer           | _Ignorer_ (also the swipe's label on Android)                               |
| Correct a balance                   | _Corriger le solde_                                                         |
| Move money from another line        | _Prendre sur une autre ligne_                                               |
| Close a month                       | _Clôturer juillet_                                                          |
| Start the weekly check-in           | _Faire le point_                                                            |
| Continue in setup                   | _Continuer_                                                                 |
| Skip in setup                       | _Passer_                                                                    |
| Finish setup                        | _Commencer_                                                                 |
| Export                              | _Exporter en CSV_, _Exporter en JSON_                                       |
| Retry after an error                | _Réessayer_                                                                 |
| Open Add from the web sidebar       | _Ajouter_                                                                   |
| Confirm a date or time picker       | _OK_                                                                        |
| Leave a web page that doesn't exist | _Aller au plan_                                                             |

### Controls, fields and spoken labels

Icon-only controls always carry one of these as their content description (Android) or `aria-label` (web).

| Where                                            | French                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Icon buttons                                     | _Retour_, _Fermer_, _Effacer_, _Rechercher_, _Plus d’actions_, _Mois précédent_, _Mois suivant_                                                                                                                                                                                                                                          |
| Icon buttons by icon                             | `edit` _Modifier_, `delete` _Supprimer_, `autorenew` _Abonnements_, `settings` _Réglages_, `check` on a dense web due row _Valider_, `edit` on a setup account row _Modifier le solde de [compte]_                                                                                                                                       |
| Date field calendar button                       | `calendar_today` _Choisir une date_                                                                                                                                                                                                                                                                                                      |
| Group icon picker                                | Theme titles and icon names from [07-iconography § Group icons](07-iconography.md#group-icons) (_Alimentation_, _Courses_…); a selected cell: _[nom], sélectionnée_                                                                                                                                                                      |
| Date picker input-mode toggle                    | _Saisir la date_ / _Afficher le calendrier_                                                                                                                                                                                                                                                                                              |
| Time picker input-mode toggle                    | _Saisir l’heure_ / _Afficher le cadran_                                                                                                                                                                                                                                                                                                  |
| `info` next to a computed figure                 | _D’où vient ce chiffre_                                                                                                                                                                                                                                                                                                                  |
| Web sidebar toggle                               | _Masquer la barre latérale_ / _Afficher la barre latérale_                                                                                                                                                                                                                                                                               |
| Remove a tag chip                                | _Retirer « courses bio »_                                                                                                                                                                                                                                                                                                                |
| Field labels                                     | _Montant_, _Nom_, _Date_ (everything else uses the glossary term)                                                                                                                                                                                                                                                                        |
| Activity search placeholder                      | _Rechercher une opération_                                                                                                                                                                                                                                                                                                               |
| Search result count (announced)                  | _12 opérations_, _1 opération_                                                                                                                                                                                                                                                                                                           |
| Activity filter chips                            | _Ligne_, _Étiquette_, _Compte_, _Type_ (in this order), with _Période_ first only while searching or filtering (D38: in the month view the header sets the period); once set: _Ligne : Courses_                                                                                                                                          |
| Date quick choices                               | _Aujourd’hui_, _Hier_, _Autre date…_                                                                                                                                                                                                                                                                                                     |
| Add, screen 2's last link and the sheet it opens | _Toutes les lignes_, as link and sheet title                                                                                                                                                                                                                                                                                             |
| Add, type switch                                 | _Dépense_, _Revenu_, _Virement_; _Remboursement_ is a toggle in the expense's options row                                                                                                                                                                                                                                                |
| Reports segments                                 | _Par mois_, _Par groupe_                                                                                                                                                                                                                                                                                                                 |
| Plan segments (Android)                          | _Lignes_, _À venir_                                                                                                                                                                                                                                                                                                                      |
| Instalment form segments                         | _Nombre de mois_, _Chaque paiement_; group label _Paiement en plusieurs fois_                                                                                                                                                                                                                                                            |
| Line kind in the line editor                     | Radio group _Genre_: _Revenu_, _Charge_, _Dépense courante_, _Épargne_                                                                                                                                                                                                                                                                   |
| Day of a weekly line in the line editor          | Select _Jour_, under _Fréquence_ and only for _Chaque semaine_: _Pas de jour fixe_ (the default), then _Lundi_, _Mardi_, _Mercredi_, _Jeudi_, _Vendredi_, _Samedi_, _Dimanche_                                                                                                                                                           |
| Plan row, spoken, a weekly line with a day       | _Courses, 140 euros prévus, 35 euros chaque mercredi._ (no day: _Courses, 155 euros prévus, 35 euros par semaine._)                                                                                                                                                                                                                      |
| Add, emoji button (no line chosen)               | _Choisir un émoji_ (none chosen), _Changer l’émoji_ (one chosen)                                                                                                                                                                                                                                                                         |
| Add, emoji picker                                | Title _Émoji_ (a sheet on Android, a popover on the web); first cell _Aucun émoji_; the other cells are the emojis themselves, spoken as such (the owner's data, not copy)                                                                                                                                                               |
| Settings switch                                  | _Rappel du soir_; time picker title _Heure du rappel_                                                                                                                                                                                                                                                                                    |
| Loading indicator                                | _Chargement…_                                                                                                                                                                                                                                                                                                                            |
| Sync status, spoken (polite announcements)       | _Pas de connexion_ (offline), _Pas de connexion, 2 opérations pas encore envoyées_ (offline with queue), _Synchronisation…_ (sending), _3 opérations n’ont pas pu être envoyées._ (failed). On Android the bar icon went with D38: the range line carries the status and the month heading speaks it (_…, hors ligne. Choisir un mois._) |
| Web Android app download                         | Sidebar and rail item _App Android_; below 600px, the page footer link _Télécharger l’app Android_                                                                                                                                                                                                                                       |
| Web sidebar sync item                            | Label _Synchronisation_; accessible name _Synchronisation, pas de connexion_                                                                                                                                                                                                                                                             |
| Comptes badge                                    | _2 virements à faire_, _1 virement à faire_                                                                                                                                                                                                                                                                                              |
| Add type switch group label                      | _Type_                                                                                                                                                                                                                                                                                                                                   |
| Web skip link                                    | _Aller au contenu_                                                                                                                                                                                                                                                                                                                       |
| Web navigation landmark                          | _Navigation principale_                                                                                                                                                                                                                                                                                                                  |

Rich tooltips (the ⓘ next to derived numbers; _par jour_ and _cette semaine_ have none: tapping them opens the breakdown sheet _D’où vient ce chiffre_):

| Number         | Tooltip                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------- |
| _Marge prévue_ | _Revenus prévus moins charges, épargne et dépenses courantes prévues._                    |
| _Avant Pocket_ | _Ce qui s’est passé ce mois-ci avant Pocket. Compte dans le budget, pas dans les soldes._ |

### Snackbars (confirmations)

| Event                                            | Text                                                     | Action    |
| ------------------------------------------------ | -------------------------------------------------------- | --------- |
| Expense saved from Activity or anywhere but Home | _Dépense enregistrée_                                    | _Annuler_ |
| Expense deleted                                  | _Dépense supprimée_                                      | _Annuler_ |
| Line archived                                    | _Ligne archivée_                                         | _Annuler_ |
| Due item confirmed                               | _Électricité validée : 71,20 €_                          | _Annuler_ |
| Transfer confirmed                               | _Virement noté_                                          | _Annuler_ |
| Pending transfer deleted                         | _Virement supprimé_                                      | _Annuler_ |
| Pending transfer ignored, from a pot payment     | _Virement ignoré. [dépense] compte dans [mois]._         | _Annuler_ |
| Pending transfer ignored, leftover to a pot      | _Virement ignoré. Les [montant] restent sur [compte]._   | _Annuler_ |
| Pending transfer ignored, pot covering a month   | _Virement ignoré. La poche [poche] garde ses [montant]._ | _Annuler_ |
| Balance corrected                                | _Solde corrigé : ajustement de −12,40 €_                 | _Annuler_ |
| Month closed                                     | _Juillet clôturé_                                        | none      |
| Month closed, leftover sent to a pot             | _Novembre clôturé. Virement à faire : 126,40 €._         | none      |
| Saved offline                                    | _Enregistrée sur le téléphone. Envoi dès que possible._  | none      |
| Export ready                                     | _Export prêt_                                            | _Ouvrir_  |

On Home, saving an expense shows **no snackbar**: the number settling is the confirmation (see [06-motion-haptics.md](06-motion-haptics.md#the-signature-moment-the-number-settles)). An undo is still available from the transaction in _Activité_.

### Overspend and calm states

| State                                           | Copy                                                                                                                                                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Line over plan                                  | _20 € de plus que prévu_                                                                                                                                                                                                          |
| Weekly line over its week                       | _8 € de plus cette semaine_                                                                                                                                                                                                       |
| Line over plan, tag before the plan             | `+20 €` (`+[montant]`), before _sur 60 €_; not spoken                                                                                                                                                                             |
| Line over plan, in quick-add's line choice      | _20 € de plus_ (_[montant] de plus_), after the hatch swatch                                                                                                                                                                      |
| Left to spend at zero                           | _Plus rien à dépenser jusqu’au 4 janvier._                                                                                                                                                                                        |
| Left to spend negative                          | _48 € de plus que le plan ce mois-ci._ + action _Prendre sur une autre ligne_                                                                                                                                                     |
| Left to spend negative, its biggest contributor | _114,35 € de plus que le plan ce mois-ci, dont 900,00 € hors plan._; a line: _…, dont 20 € de plus que prévu sur Sorties._ The biggest overspent line, or hors plan when larger; the named part a link to Activity filtered on it |
| Past month, not closed, negative                | _48 € de plus que le plan en novembre._ + action _Clôturer novembre_                                                                                                                                                              |
| Line exactly on plan                            | _Tout est dépensé_                                                                                                                                                                                                                |
| Line unused                                     | _Rien dépensé_                                                                                                                                                                                                                    |

**Two framings of a line's budget, on purpose** (owner's decision, [visual hierarchy audit](../audits/2026-12-11-visual-hierarchy.md), D1). Each screen answers its own question, so the same line reads two ways:

| Screen                | Framing                         | Example (Courses this week, Sorties over)    | Why                                                      |
| --------------------- | ------------------------------- | -------------------------------------------- | -------------------------------------------------------- |
| Home, weekly check-in | spent _sur_ planned, real first | _22,00 € sur 35 €_; _20 € de plus que prévu_ | "how is this line going?": the pair and its bar          |
| Add (the line choice) | what's left, _reste_            | _reste 13 €_; over its plan, _20 € de plus_  | "where can this expense go?": the room left on each line |

Overspend is in words on both, never a negative number (_−20 €_ is wrong everywhere).

### Home banners

One at a time, above the hero ([home.md](screens/home.md#banners)). Headlines have no final period, like notification titles.

| Banner                                     | Icon              | Headline                                                                                                                                                     | Supporting line                                                                      | Action                                           |
| ------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Sync failed                                | `sync_problem`    | _3 opérations n’ont pas pu être envoyées._                                                                                                                   | none                                                                                 | _Réessayer_                                      |
| Month to close                             | `event_available` | _Novembre est terminé_                                                                                                                                       | _Clôture-le en 10 secondes._                                                         | _Clôturer_ (accessible name _Clôturer novembre_) |
| Check-in due                               | `checklist`       | _Le point de la semaine_                                                                                                                                     | _189 € dépensés cette semaine._                                                      | _Faire le point_                                 |
| Pending transfers, one (after Phase 5)     | source avatar     | _180 € à reprendre de la poche Voyage_ / for a leftover sent to a pot: _126,40 € à mettre dans la poche Voyage_ (_[montant] à mettre dans la poche [poche]_) | the row's why line: _Pour Billets de train, payé avec la poche · depuis le 1er déc._ | _Ignorer_, _C’est fait_                          |
| Pending transfers, several (after Phase 5) | `pending`         | _2 virements à faire · 306,40 €_ (_[n] virements à faire · [montant]_, the total in pencil)                                                                  | none                                                                                 | _Voir_                                           |

The sync-failure headline keeps its period: it's the same sentence as the error, word for word.

The pending transfers' banner, spoken: with one transfer, its row's label (_Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre._); with several, _2 virements à faire, 306 euros 40 prévus_ (_[n] virements à faire, [montant] prévus_). One pot covering a month reads as a pot payment does: _50 € à reprendre de la poche Voyage_.

### Empty states

| Where                                     | Headline                                                   | Body / action                                                                                                            |
| ----------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Home before setup                         | _Prépare ton premier mois_                                 | Button _Commencer_                                                                                                       |
| Activity, no operations this month        | _Rien ce mois-ci pour l’instant_                           | Button _Ajouter une dépense_                                                                                             |
| Activity search, no results               | _Aucune opération pour « vétérinaire »_                    | Text button _Effacer la recherche_                                                                                       |
| Plan, no lines in a group                 | _Aucune ligne dans ce groupe_                              | The group's own text button _Ajouter une ligne_                                                                          |
| Accounts, no pots                         | _Pas encore de poche_                                      | Text _Une poche met de l’argent de côté pour un projet._ + _Créer une poche_                                             |
| Upcoming, nothing left due                | _Tout est passé ce mois-ci_                                | none                                                                                                                     |
| Subscriptions, none                       | _Aucun abonnement_                                         | Text _Coche « Abonnement » sur une charge pour la voir ici._                                                             |
| Reports, first month                      | _Les rapports apparaissent après ton premier mois clôturé_ | none                                                                                                                     |
| Plan, archived lines, none                | _Aucune ligne archivée._                                   | none (section variant)                                                                                                   |
| A destination not built yet (placeholder) | _Cet écran arrive bientôt._                                | none; the destination's icon in the pocket; the top app bar keeps the destination's title, the headline is this sentence |
| Web, page not found                       | _Cette page n’existe pas._                                 | Button _Aller au plan_                                                                                                   |
| Web, unexpected error                     | _Le serveur ne répond pas. Réessaie dans un moment._       | Button _Réessayer_ (error variant)                                                                                       |

### Errors

| Situation                                                                                                                                                                  | Copy                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Amount missing on save                                                                                                                                                     | Field state + _Indique un montant_                                                                                                                         |
| Amount zero                                                                                                                                                                | _Le montant doit être supérieur à 0_                                                                                                                       |
| Adjustment of 0 (an adjustment can be negative)                                                                                                                            | _Le montant ne peut pas être 0_                                                                                                                            |
| Amount over 99 999 999,99 € (the server's bound, for balances and plans); a transaction amount over 99 999,99 € (the keypad and the web parser's cap, narrower on purpose) | _Montant trop élevé_                                                                                                                                       |
| Weekly frequency on a line that isn't spending                                                                                                                             | _Seule une dépense courante peut se prévoir par semaine_                                                                                                   |
| A day on a line that isn't weekly (API only)                                                                                                                               | _Seule une ligne prévue par semaine peut avoir un jour_                                                                                                    |
| One-off line without its month                                                                                                                                             | _Choisis le mois_                                                                                                                                          |
| Savings line without its pot                                                                                                                                               | _Choisis la poche_                                                                                                                                         |
| Instalment count of 0 (_Nombre de mois_)                                                                                                                                   | _Indique au moins 1 mois_                                                                                                                                  |
| Instalment with a total but no count, or the reverse                                                                                                                       | _Indique le montant total et le nombre de mois_                                                                                                            |
| Instalment with neither a count nor the payments                                                                                                                           | _Indique le nombre de mois ou chaque paiement_                                                                                                             |
| Instalment payments that don't add up to the total                                                                                                                         | _Les paiements doivent faire le montant total_                                                                                                             |
| Transfer without a destination (on _Vers_)                                                                                                                                 | _Choisis le compte de destination_                                                                                                                         |
| A destination on anything but a transfer (API only)                                                                                                                        | _Seul un virement a un compte de destination_                                                                                                              |
| A negative month override on a line that isn't weekly                                                                                                                      | _Le montant ne peut pas être négatif_                                                                                                                      |
| A transaction dated after today                                                                                                                                            | _La date ne peut pas être dans le futur_                                                                                                                   |
| Deleting a group that still has lines (API only)                                                                                                                           | _Ce groupe a encore des lignes_                                                                                                                            |
| A pot in an account that isn't savings (API only)                                                                                                                          | _Une poche doit être dans un compte épargne_                                                                                                               |
| A write that needs the budget months before the start day is chosen (API only)                                                                                             | _Choisis d’abord le jour de début du mois_                                                                                                                 |
| A second automatic entry for a line occurrence that already has one (API only)                                                                                             | _Cette échéance est déjà enregistrée_                                                                                                                      |
| Changing an account with transactions to or from a loan (API only)                                                                                                         | _Le type d’un compte avec des opérations ne peut pas changer_                                                                                              |
| Making the default account a loan (API only)                                                                                                                               | _Le compte par défaut ne peut pas être un prêt_                                                                                                            |
| Validating, skipping or moving money in a closed month (API only)                                                                                                          | _[Mois] est clôturé : ses montants ne changeront pas._                                                                                                     |
| Something deleted meanwhile (API only)                                                                                                                                     | _Cet élément n’existe plus_                                                                                                                                |
| Name missing (line)                                                                                                                                                        | _Donne un nom à cette ligne_                                                                                                                               |
| Name missing (group)                                                                                                                                                       | _Donne un nom à ce groupe_                                                                                                                                 |
| Name missing (account)                                                                                                                                                     | _Donne un nom à ce compte_                                                                                                                                 |
| Name missing (pot)                                                                                                                                                         | _Donne un nom à cette poche_                                                                                                                               |
| Description longer than 200 characters                                                                                                                                     | _200 caractères au maximum_ (pattern: _{n} caractères au maximum_)                                                                                         |
| Tag longer than 60 characters                                                                                                                                              | _60 caractères au maximum_                                                                                                                                 |
| An expense's name longer than 60 characters                                                                                                                                | _60 caractères au maximum_                                                                                                                                 |
| Day out of range                                                                                                                                                           | _Choisis un jour entre 1 et 31_                                                                                                                            |
| End before start                                                                                                                                                           | _La fin doit être après le début_                                                                                                                          |
| Offline (web)                                                                                                                                                              | Banner _Pas de connexion. Les modifications ne sont pas enregistrées._                                                                                     |
| Offline (Android, logging)                                                                                                                                                 | No error: queued, see snackbar above                                                                                                                       |
| Sync failed after retries                                                                                                                                                  | _3 opérations n’ont pas pu être envoyées._ Action _Réessayer_                                                                                              |
| Server unreachable                                                                                                                                                         | _Le serveur ne répond pas. Réessaie dans un moment._                                                                                                       |
| Phone, the queue of unsent changes can't be read or saved (sync sheet rows and badge)                                                                                      | _Le téléphone n’a pas pu l’enregistrer. Réessaie._                                                                                                         |
| A server save failed (any form: setup, sheets, Plan editors)                                                                                                               | At the top of the form: _Le serveur ne répond pas. Réessaie dans un moment._ with _Réessayer_; values kept, see [Saving states](patterns.md#saving-states) |
| Pot doesn't hold enough (paying with a pot on Add)                                                                                                                         | _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois._ (information, not an error)                             |
| Pot holds less than a negative leftover (month close)                                                                                                                      | _La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants seront gardés pour décembre._ (information, not an error)                       |

#### Checks the API also makes

Every check in the shared schemas has a French message, so a request that slips past the client never shows English. A check a person can trip has its own message, and the client shows it on the field when the API names it ([Forms and validation](patterns.md#forms-and-validation)). The rest guard values a picker or the app sets, so only a broken client sends them: they share _La requête est invalide._, which never shows on a field. A save that fails this way shows _La requête est invalide._ at the top of the form, where a save failure goes, without _Réessayer_ (the same request would fail again).

| Check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Copy                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| A date that isn't a real date (typed in the web date field, as 30/02/2026)                                                                                                                                                                                                                                                                                                                                                                                                                            | _Date invalide_                                  |
| Due day missing (income, a bill, savings) or out of range                                                                                                                                                                                                                                                                                                                                                                                                                                             | _Choisis un jour entre 1 et 31_ (as above)       |
| A pot's starting balance below 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | _Le montant ne peut pas être négatif_ (as above) |
| A month, time or weekday that isn't real; a group or pot without an icon; a group color that isn't one of the ten; a value outside its list (line kind, frequency, type, account type, an expense's emoji); a name or an emoji on an operation that isn't an expense or a refund; a malformed id, or a missing one the form always sets (a savings line's pot and a transfer's destination have their own messages above); anything else, or a body that isn't the expected shape (malformed request) | _La requête est invalide._                       |

### Confirmation dialogs

Title is the question, body says the consequence, buttons are verbs.

| Action                     | Title                            | Body                                                                                  | Buttons                                               |
| -------------------------- | -------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Delete a line with history | _Supprimer « Courses » ?_        | _Ses 46 opérations passeront hors plan. Pour garder l’historique, archive-la plutôt._ | _Archiver_, _Supprimer_ (error color text), _Annuler_ |
| Delete an account          | _Supprimer « Livret A » ?_       | _Possible seulement s’il n’a aucune opération. Sinon, archive-le._                    | _Supprimer_, _Annuler_                                |
| Reopen a closed month      | _Rouvrir novembre ?_             | _Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé._                  | _Rouvrir_, _Annuler_                                  |
| Leave with unsaved changes | _Abandonner les modifications ?_ | none                                                                                  | _Abandonner_, _Continuer l’édition_                   |

### Notifications (Android, local)

| Notification                                      | Title                       | Text                                                                                                                                                                             | Tap opens       |
| ------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Daily log reminder (only if nothing logged today) | _Une dépense aujourd’hui ?_ | _Note-la en 5 secondes._                                                                                                                                                         | Add             |
| Weekly check-in                                   | _Le point de la semaine_    | _Fais le point sur ta semaine. Des dépenses hors plan sont à ranger._ (no amount, no count: nothing private on a lock screen; the second sentence only with something hors plan) | Weekly check-in |
| Month close                                       | _Novembre est terminé_      | _Clôture-le en 10 secondes._                                                                                                                                                     | Month close     |
| Due item today (no separate notification in v1)   | n/a                         | n/a                                                                                                                                                                              | n/a             |

Notification channels (Android settings): _Rappels_ (daily and weekly) and _Clôture du mois_. Small icon: the pocket glyph, monochrome.

### Quick-add shortcut (launcher long-press)

- Shortcut label: _Dépense_ (short), _Ajouter une dépense_ (long).
- Icon: `add` on _Encre_ in the launcher's shortcut circle.

### Flow copy

Strings used by [patterns.md](patterns.md), grouped by flow. Bracketed parts are filled in at runtime.

#### Forms

| Where                                  | French                                          |
| -------------------------------------- | ----------------------------------------------- |
| Optional field label suffix            | _(facultatif)_, e.g. _Description (facultatif)_ |
| Expand optional fields                 | _Plus d’options_                                |
| Planned amount field label             | _Montant prévu_                                 |
| Real amount field label (Valider)      | _Montant réel_                                  |
| Planned reminder under a real field    | _Prévu : [montant]_                             |
| Too many decimals                      | _Deux chiffres après la virgule au maximum_     |
| Amount too large                       | _Montant trop élevé_                            |
| Transfer with same account twice       | _Choisis deux comptes différents_               |
| Transfer fields                        | _De_, _Vers_                                    |
| Errors to fix on submit (announcement) | _[n] champs à corriger_                         |
| Saving state (announcement)            | _Enregistrement…_                               |
| Section failed to load                 | _Impossible de charger cette partie._           |
| Feature needs connection (Android)     | _Disponible en ligne_                           |
| Multi-select apply                     | _Appliquer_                                     |
| Back a step                            | _Retour_                                        |
| Finish a page                          | _Terminé_                                       |

#### Add and transactions

| Where                       | French                                                                          |
| --------------------------- | ------------------------------------------------------------------------------- |
| No line selected on Add     | _Hors plan_ (existing term, now also a label on Add)                            |
| Content description, refund | _Nouveau remboursement_                                                         |
| Paid from a pot option, set | _Payé avec la poche [nom]_                                                      |
| Keypad long-press action    | _Tout effacer_ (custom action; key labels: _Virgule_, _Double zéro_, _Effacer_) |
| Income saved                | _Revenu enregistré_                                                             |
| Transfer saved              | _Virement enregistré_                                                           |
| Refund saved                | _Remboursement enregistré_                                                      |
| Non-expense deleted         | _Opération supprimée_                                                           |
| Closed-month edit note      | _[Mois] est clôturé. La différence sera reportée sur [mois courant]._           |
| Carried entry row           | _Reporté de [mois]_ (e.g. _Reporté de novembre +18 €_)                          |
| Skip an occurrence (action) | _Pas ce mois-ci_                                                                |
| Skip snackbar               | _[Ligne] : pas ce mois-ci_                                                      |
| Auto-logged, screen reader  | _enregistrée automatiquement_                                                   |

#### Offline and sync

| Where                                       | French                                                            |
| ------------------------------------------- | ----------------------------------------------------------------- |
| Pending marker                              | _Pas encore envoyée_                                              |
| Failed marker                               | _Pas envoyée_                                                     |
| Sync status, offline                        | _Pas de connexion_                                                |
| Sync status, offline with queue             | _Pas de connexion, [n] opérations pas encore envoyées_            |
| Range-line sync segment, offline            | _hors ligne_ (after _·_, with `cloud_off`; Comptes' subtitle too) |
| Range-line sync segment, offline with queue | _hors ligne · [n] en attente_                                     |
| Range-line sync segment, sending            | _envoi…_                                                          |
| Range-line sync segment, failed             | _[n] non envoyées_ (singular _1 non envoyée_)                     |
| Conflict note                               | _Modifiée ailleurs, puis remplacée par cette version._            |
| Line deleted meanwhile                      | _Sa ligne a été supprimée entre-temps._                           |
| Offline search scope                        | _Pas de connexion : recherche sur les 13 derniers mois._          |

#### Confirmations and snackbars

| Where                  | French                                                                                                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account archived       | _Compte archivé_                                                                                                                                                                                               |
| Line deleted           | _Ligne supprimée_                                                                                                                                                                                              |
| Group deleted          | _Groupe supprimé_                                                                                                                                                                                              |
| Group can't be deleted | _Déplace ou supprime ses lignes d’abord._                                                                                                                                                                      |
| Pot deleted            | _Poche supprimée_                                                                                                                                                                                              |
| Pot can't be deleted   | _Vide la poche d’abord._                                                                                                                                                                                       |
| Tag deleted            | _Étiquette supprimée_                                                                                                                                                                                          |
| Override removed       | _Montant de [mois] retiré_                                                                                                                                                                                     |
| Start day dialog       | _Changer le début du mois ?_ / _[mois courant] garde ses dates. [mois suivant] ira du [date] au [date], puis chaque mois commencera le [jour]._ / _Changer_, _Annuler_                                         |
| Archived sections      | Archived things are hidden from their screen and listed from the overflow menu: _Lignes archivées_ (Plan), _Comptes archivés_ (Comptes); each row has meta _Archivée_ / _Archivé_ and the action _Désarchiver_ |

#### Search

| Where                    | French                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Filter chips             | _Ligne_, _Étiquette_, _Compte_, _Type_; _Période_ first while searching or filtering (D38)                               |
| Period quick choices     | _Ce mois-ci_, _Mois dernier_, _Cette année_, _Tout_ (the _Période_ chip, while searching or filtering)                   |
| Clear filters            | _Effacer les filtres_                                                                                                    |
| Results summary          | _[n] opérations, [montant] au total_ / _[n] opérations, [montant] de dépenses_ (e.g. _12 opérations, 486,30 € au total_) |
| No results, filters only | _Aucune opération avec ces filtres_                                                                                      |

#### Pickers and months

| Where                   | French                                                                                                                                                                                                                                                                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New group from a picker | _Nouveau groupe_                                                                                                                                                                                                                                                                                                                                                                                  |
| Day 29 to 31 helper     | _Les mois plus courts : le dernier jour._                                                                                                                                                                                                                                                                                                                                                         |
| Back to current month   | _Revenir à [mois]_, with _[mois]_ the current month in lower case (_Revenir à décembre_): the back-to-now accessory above the dock (Android, web compact) and the text button at the end of the month row (web medium+), shown only away from the current month. The month list's top row while away: _Revenir à ce mois-ci_. See the [bars spec](../superpowers/specs/2026-12-09-bars-design.md) |
| Future month note       | _Mois à venir : seulement le plan._                                                                                                                                                                                                                                                                                                                                                               |
| Change scope            | _Changer pour tous les mois_ (pairs with the existing _Changer pour ce mois seulement_)                                                                                                                                                                                                                                                                                                           |
| Column header           | _Prévu_ (pairs with the existing _Réel_)                                                                                                                                                                                                                                                                                                                                                          |

#### Overspending and moving money

| Where                                                | French                                                                                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Sheet title                                          | _Prendre sur une autre ligne_ (future month: _Prendre sur une autre ligne en janvier_)                                             |
| Source room                                          | _105 € disponibles_ (savings: _29,17 € prévus_)                                                                                    |
| Spending section and its helper                      | _Dépenses courantes_ / _Ne change pas le reste à dépenser._                                                                        |
| Savings section and its helper                       | _Épargne pas encore versée_ / _Augmente le reste à dépenser d’autant._                                                             |
| Button                                               | _Prendre 20 € sur Cadeaux_; 40 characters at most, so a long source is named by its short form: _Prendre 29,17 € sur la provision_ |
| Snackbar                                             | _20 € pris sur Cadeaux pour Sorties_ + _Annuler_                                                                                   |
| Snackbar, move from a negative hero (no target line) | _29,17 € pris sur Provision assurance auto_ + _Annuler_                                                                            |
| Capped amount, field helper                          | _25 € au maximum sur Coiffeur_ (pattern: _[montant] au maximum sur [ligne]_)                                                       |
| No source with room                                  | _Aucune ligne n’a de reste ce mois-ci._                                                                                            |
| Negative hero, no savings left to shift              | _Aucune épargne à décaler ce mois-ci. Tu choisiras quoi faire du reste à la clôture._                                              |

#### Pots

| Where                        | French                                                                |
| ---------------------------- | --------------------------------------------------------------------- |
| Pot transfer above available | _La poche [nom] contient [montant]._                                  |
| Comptes section              | _Virements à faire_                                                   |
| Pending transfer row         | _De la poche [nom] vers [compte]_ / _De [compte] vers la poche [nom]_ |

#### Month close

| Where                                | French                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Waiting for an older close           | _Clôture d’abord [mois]._                                                                                                                                                                                                                                                                                                                                           |
| Step indicator                       | _Étape [n] sur [total]_                                                                                                                                                                                                                                                                                                                                             |
| Step 1 title                         | _Toujours à valider_                                                                                                                                                                                                                                                                                                                                                |
| Step 1 body                          | _Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._ (one item: _Pas encore confirmé. Si tu clôtures sans le valider, il compte pour 0 €._). Replaces the two sentences of wave 5d (visual hierarchy audit, C5)                                                                                                                          |
| Under plan, close row                | _[montant] de moins que prévu_ (e.g. _8,70 € de moins que prévu_)                                                                                                                                                                                                                                                                                                   |
| Rollover carry                       | _[montant] reportés sur [mois]_ (overspent: _[montant] en moins sur [mois]_)                                                                                                                                                                                                                                                                                        |
| Leftover explanation                 | _[montant] restaient le [date], moins [montant] reportés sur [ligne]._ (no carry: _[montant] restaient le [date]._; several lines: _sur 2 lignes_; an overspent rollover: _[montant] restaient le [date], plus [montant] en moins sur [ligne]._, both signs: _…, moins [montant] reportés sur [ligne], plus [montant] en moins sur [ligne]._, approved 10 December) |
| Leftover kept (closed month summary) | _Gardé pour [mois] : [montant]_ (the whole leftover: no split in v1)                                                                                                                                                                                                                                                                                                |
| Zero leftover                        | _Rien à reporter._                                                                                                                                                                                                                                                                                                                                                  |
| No choice made                       | _Choisis quoi faire du reste_                                                                                                                                                                                                                                                                                                                                       |
| Close snackbar with transfer         | _[Mois] clôturé. Virement à faire : [montant]._                                                                                                                                                                                                                                                                                                                     |
| Queued operations during close       | _[n] opérations pas encore envoyées seront comptées à l’envoi._                                                                                                                                                                                                                                                                                                     |
| Reopen refused, ops unsent           | _[n] opérations pas encore envoyées : envoie-les avant de rouvrir._ (one: _1 opération pas encore envoyée : envoie-la avant de rouvrir._), a snackbar with _Réessayer_ that sends them (Android, gate 5c)                                                                                                                                                           |
| Late change, spoken hint             | _Voir les opérations ajoutées après clôture_ (TalkBack hint on _Modifié après clôture_, which opens Activity filtered to _Ajoutée après clôture_)                                                                                                                                                                                                                   |
| Weekly check-in mention              | _[Mois] modifié après clôture : [montant] reportés sur [mois]._                                                                                                                                                                                                                                                                                                     |
| Re-close after a done transfer       | _Déjà mis dans la poche [nom] : [montant]_ (an earlier cover from the pot was done: _Déjà couvert par la poche [nom] : [montant]_, wave 5d)                                                                                                                                                                                                                         |
| Reopen refused, a later month closed | _Rouvre d’abord [mois]._ (only the latest closed month can be reopened; approved 10 December)                                                                                                                                                                                                                                                                       |
| Cover with a pot that holds less     | _La poche [nom] couvre [montant], les [montant] restants sont gardés pour [mois]._ (approved 10 December)                                                                                                                                                                                                                                                           |

#### Weekly check-in

| Where                          | French                                                                                                                                                                                                                                                   |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sections                       | _Cette semaine_, _Hors plan à ranger_, _La semaine prochaine_, _Solde du [compte]_ (e.g. _Solde du compte courant_)                                                                                                                                      |
| Line chips on an unplanned row | the two most used spending lines by name, then _Autre…_ (opens the line picker); spoken _Ranger dans : [ligne], [ligne], Autre._ (Phase 6: replaces the single chip _Choisir une ligne_)                                                                 |
| Assigned snackbar              | _Rangée dans [ligne]_                                                                                                                                                                                                                                    |
| Assigned, inline on the row    | _Rangée dans [ligne]_ with _Annuler_; announced _Rangée dans [ligne]._                                                                                                                                                                                   |
| Title and week                 | _Le point de la semaine_ / _Semaine du [date courte]_ (_Semaine du 7 déc._)                                                                                                                                                                              |
| Week total                     | _[montant]_ / _dépensés du [jour] [n] au [jour] [n] [mois]_ (_dépensés du lundi 7 au dimanche 13 décembre_); spoken _Cette semaine, [montant] dépensés, du [jour] [n] au [jour] [n] [mois]._                                                             |
| The month in one line          | _Reste à dépenser en [mois]_ / _[montant] par jour jusqu’au [date]_ (_33,29 € par jour jusqu’au 4 janvier_)                                                                                                                                              |
| Week straddling two months     | each part of the week in its budget month, joined by a comma: a range _Du [n] au [n] [mois] en [mois]_, one day _Le [n] [mois] en [mois]_ (_Du 1er au 4 janvier en décembre, du 5 au 7 en janvier._, _Le 4 janvier en décembre, du 5 au 10 en janvier._) |
| First week                     | _Depuis tes premiers pas, [jour] [n]._ (_Depuis tes premiers pas, mercredi 9._)                                                                                                                                                                          |
| Already done                   | _Fait [jour] à [heure]_ (_Fait dimanche à 19:05_); _Terminer_ becomes _Fermer_                                                                                                                                                                           |
| Hors plan row                  | meta _[Jour] [n] [mois]_, plus _, [compte]_ when not the default account; spoken _[nom], [montant], [jour] [n] [mois], hors plan. Ranger dans : [ligne], [ligne], Autre._                                                                                |
| Balance step                   | _Solde dans Pocket_, field _Solde affiché par ta banque_, preview _Ajustement de [montant]_, _Corriger_, _C’est le même solde_; after: _Vérifié le [date]_; offline on Android: _Disponible en ligne_                                                    |
| A month to close               | _[Mois] est terminé._ / _Clôturer [mois]_                                                                                                                                                                                                                |

#### Setup

| Step | Title                                | Help and other strings                                                                                                                                                                                                                                                                                      |
| ---- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | _Quand commence ton mois ?_          | _Le jour où ta paie arrive, en général._, _Le 1er du mois_, _Le [jour]_, _Un autre jour_, _Ton mois de [mois] ira du [date] au [date]._, _En février, ton mois commencera le 28._                                                                                                                           |
| 2    | _Tes comptes aujourd’hui_            | _Le solde affiché par ta banque maintenant. Pas besoin d’historique._, add chips by type _Compte courant_, _Compte épargne_, _Titres-restaurant_, _Espèces_, _Prêt_; sheet fields _Nom_, _Solde aujourd’hui_ (a loan: _Reste à payer_, _Mensualité_, _Prélevé le_, _Jusqu’à_); _Compte courant, par défaut_ |
| 3    | _Tes poches_                         | _Une poche met de l’argent de côté pour un projet. Elle vit dans un compte épargne._, _[compte] : [montant], dont [montant] non attribués_, _Créer une poche_, _Ajoute d’abord un compte épargne pour créer une poche._                                                                                     |
| 4    | _Tes groupes_                        | _Coche ceux qui te servent. Tu pourras en ajouter d’autres._, text button _Nouveau groupe_                                                                                                                                                                                                                  |
| 5    | _Ton plan_                           | _Ce que tu prévois chaque mois : paie, loyer, courses…_, _Ajouter une ligne_, _Enregistrer et ajouter_, _Marge prévue en [mois]_; with no income line, the note _Sans revenu prévu, le reste à dépenser sera négatif._ (_Continuer_ still works)                                                            |
| 6    | _Ce qui s’est déjà passé ce mois-ci_ | _Tes soldes d’aujourd’hui en tiennent déjà compte._, _Coche ce qui est passé depuis le [date]._, _Revenus et charges_, _Déjà dépensé au quotidien_, _Détailler par ligne_, _Reste à dépenser aujourd’hui_                                                                                                   |

#### Settings

| Where                               | French                                                                                                                                                                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sections                            | _Budget_, _Rappels_, _Mes données_                                                                                                                                                                                                                                    |
| Start day row                       | _Début du mois_ / _Le [jour] ([début] → [fin])_ (_Le 5 (5 déc. → 4 janv.)_; the 1st: _Le 1er (1er déc. → 31 déc.)_); web: _[Mois] : [début] → [fin]_ under the select (_Décembre : 5 déc. → 4 janv._); spoken _Début du mois, le [jour]._                             |
| Start day sheet                     | _Début du mois_ / _Le 1er du mois_, _Le [jour]_, _Un autre jour_ / live sentence _[Mois] ira du [date] au [date]._ / _Enregistrer_, then the start day dialog                                                                                                         |
| Default account                     | _Compte par défaut_ / the account's name                                                                                                                                                                                                                              |
| Reminder rows (Android)             | _Rappel du soir_ / _À [heure], si rien n’est noté_; _Point de la semaine_ / _[Jour] à [heure]_ (_Dimanche à 19:00_); _Clôture du mois_ / _Le lendemain de la fin du mois_; spoken _[rappel], activé, à [heure parlée], si rien n’est noté._ or _[rappel], désactivé._ |
| Reminder pickers (Android)          | _Heure du rappel_ (time picker); the _Point de la semaine_ sheet with _Jour_ (_Lundi_ … _Dimanche_) and _Heure_                                                                                                                                                       |
| Reminders on the web                | _Les rappels se règlent dans l’appli Android._                                                                                                                                                                                                                        |
| Permission row (Android)            | _Les notifications sont désactivées pour Pocket._ with _Autoriser_ (not asked yet) or _Ouvrir les réglages_ (refused)                                                                                                                                                 |
| Export rows                         | _Exporter en CSV_, _Exporter en JSON_ (web: _Exporter toutes tes données_ above the two buttons); then _Export prêt_ (Android: with _Ouvrir_) or _L’export n’a pas abouti._ with _Réessayer_                                                                          |
| Footer                              | the version row (App update, below); _Serveur : [hôte]_; _Synchronisé à [heure]_ (Android). Web: _Pocket [version], synchronisé à [heure]_                                                                                                                            |
| Android system link (screen reader) | _Paramètres supplémentaires dans l’application_ (the system's own label for the settings shortcut; not Pocket copy)                                                                                                                                                   |

#### App update (Android)

Approved 11 December 2026 (Phase 6 plan, Open questions 2). The dialog's second line was reworded the same day to stay true once the data lives on the phone (local-first): _Tes données sont conservées._

| Where                      | French                                                                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Launch dialog              | _Nouvelle version de Pocket_ / _Elle s’installe par-dessus l’actuelle. Tes données sont conservées._ / _Installer_, _Plus tard_                             |
| Version row (_Réglages_)   | _Pocket [version] ([build])_; under it _À jour_ or _Nouvelle version disponible_; action _Rechercher une mise à jour_, or _Installer_ when one is available |
| Manual check, nothing new  | snackbar _Pocket est à jour._                                                                                                                               |
| Downloading                | _Téléchargement… [n] %_                                                                                                                                     |
| Download failed            | _Le téléchargement n’a pas abouti._ / _Réessayer_                                                                                                           |
| Check failed               | _Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé._ / _Réessayer_                                                              |
| Install permission missing | _Autorise Pocket à installer des applis pour finir la mise à jour._ / _Ouvrir les réglages_                                                                 |
| Installer didn't open      | _L’installation n’a pas pu s’ouvrir. Rien n’a été installé._ / _Réessayer_ (audit round, owner's word, 11 December)                                         |
| Offline                    | _Disponible en ligne_                                                                                                                                       |

#### Export files

The CSV zip (patterns.md § Export) has one file per table, with French headers in this order. Cells: amounts from cents with a decimal comma, no thousands separator, no currency sign and a plain `-` for negatives (`1234,56`, `-12,00`: the one place U+2212 and U+202F aren't used, so spreadsheets read numbers); dates `dd/mm/yyyy`; times `dd/mm/yyyy hh:mm`, Paris; months `2026-12`; yes and no `oui` / `non`; empty for none; types and kinds in their glossary words. Every file ends with _Id_ so rows can be matched with the JSON.

| File                       | Headers                                                                                                                                                                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `operations.csv`           | _Date_; _Type_; _Montant_; _Compte_; _Poche_; _Vers le compte_; _Vers la poche_; _Ligne_; _Compte pour_; _Nom_; _Emoji_; _Description_; _Étiquettes_ (joined by `, `); _Payée avec la poche_; _Avant Pocket_; _Origine_ (_Manuelle_, _Automatique_, _À valider_); _Supprimée le_; _Id_ |
| `lignes.csv`               | _Groupe_; _Nom_; _Genre_; _Montant_; _Fréquence_; _Jour_; _Premier mois_; _Jour du mois_; _À partir de_; _Jusqu’à_; _Automatique_; _Abonnement_; _Report_; _Compte par défaut_; _Poche_; _Payée par la poche_; _Prêt_; _Montant total_; _Nombre de paiements_; _Archivée le_; _Id_     |
| `montants-par-mois.csv`    | _Ligne_; _Mois_; _Montant_; _Id_                                                                                                                                                                                                                                                       |
| `groupes.csv`              | _Nom_; _Icône_; _Couleur_; _Archivé le_; _Id_                                                                                                                                                                                                                                          |
| `comptes.csv`              | _Nom_; _Type_; _Solde de départ_; _Date de départ_; _Vérifié le_; _Archivé le_; _Id_                                                                                                                                                                                                   |
| `poches.csv`               | _Compte_; _Nom_; _Icône_; _Solde de départ_; _Objectif_; _Pour_; _Archivée le_; _Id_                                                                                                                                                                                                   |
| `virements-a-faire.csv`    | _Genre_ (_À reprendre_, _Reste mis de côté_, _Couverture_); _De_; _Depuis la poche_; _Vers_; _Vers la poche_; _Montant_; _Mois_; _Fait le_; _Supprimé le_; _Id_                                                                                                                        |
| `mois.csv`                 | _Mois_; _Du_; _Au_; _Clôturé le_; _Rouvert le_; _Revenus_; _Dépenses_; _Épargne_; _Hors plan_; _Reste du mois_; _Choix_ (_Poche [poche]_, _Gardé_); _Id_                                                                                                                               |
| `reports.csv`              | _Vers le mois_; _Montant_; _Raison_ (_Report_, _Reste_, _Modifié après clôture_); _Depuis le mois_; _Ligne_; _Id_                                                                                                                                                                      |
| `etiquettes.csv`           | _Nom_; _Id_                                                                                                                                                                                                                                                                            |
| `debut-du-mois.csv`        | _À partir de_; _Jour_                                                                                                                                                                                                                                                                  |
| `points-de-la-semaine.csv` | _Semaine du_; _Fait le_; _Id_                                                                                                                                                                                                                                                          |

The settings row (default account, reminders) and the log of writes into closed months are in the JSON only.

#### Notifications, export, web

| Where                                                             | French                                                                                                                                                                              |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission explanation                                            | _Des rappels ?_ / _Un rappel le soir si tu n’as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages._ / _Activer les rappels_, _Pas maintenant_ |
| Permission denied                                                 | _Les notifications sont désactivées pour Pocket._ / _Ouvrir les réglages_                                                                                                           |
| Settings section                                                  | _Mes données_                                                                                                                                                                       |
| Export progress                                                   | _Préparation de l’export…_                                                                                                                                                          |
| Export missing queued operations                                  | _[n] opérations pas encore envoyées ne sont pas dans l’export._ (one: _1 opération pas encore envoyée n’est pas dans l’export._)                                                    |
| List-detail regions (screen reader)                               | _Liste_, _Détail_                                                                                                                                                                   |
| Web page description (meta)                                       | _Ton budget personnel_                                                                                                                                                              |
| Android app download not available yet (the APK link answers 404) | _L’app Android n’est pas encore disponible._                                                                                                                                        |

Login, password, session and log-out strings were removed with the login on 8 December 2026. Sign-in copy returns with Google sign-in ([Signing in](../superpowers/specs/2026-12-08-google-accounts-design.md#signing-in)).

### Component copy

Strings used inside [components/pocket-components.md](components/pocket-components.md). `{…}` is filled in at runtime.

#### Rows and progress

| French                                                                                          | Where                                |
| ----------------------------------------------------------------------------------------------- | ------------------------------------ |
| _sur {montant}_                                                                                 | second amount in a pair (_sur 60 €_) |
| _Cette semaine_                                                                                 | weekly line label                    |
| _{réel} sur {prévu} ce mois-ci_                                                                 | weekly line, month line              |
| _{n} dépenses_                                                                                  | Hors plan row                        |
| _{montant} chaque {jour}_ (_35 € chaque mercredi_; no day: _35 € par semaine_)                  | weekly line meta in Plan, with a day |
| _Hors plan_, _Hors plan, {description}_ (_Hors plan, pharmacie de garde_)                       | named expense row, no line           |
| _Rien de prévu ce mois-ci_                                                                      | zero-plan line                       |
| _dont {montant} reportés de {mois}_                                                             | rollover line meta                   |
| _{montant} en moins, reportés de {mois}_                                                        | negative carry                       |
| _Prélevé le {jour} {mois court}_, _Reçu le {jour} {mois court}_, _Versé le {jour} {mois court}_ | settled dated line                   |
| _Prévu le {jour}, à valider_                                                                    | due date passed                      |
| _Le {jour}, à valider_                                                                          | à valider, not yet due               |
| _À valider, aujourd’hui_                                                                        | due today                            |
| _Aujourd’hui_, _Hier_                                                                           | day headers, date chip               |

#### Add

| French                                              | Where                                                     |
| --------------------------------------------------- | --------------------------------------------------------- |
| _Montant maximum : 99 999,99 €_                     | keypad helper                                             |
| _Virgule_, _Double zéro_, _Effacer_, _Tout effacer_ | keypad spoken labels                                      |
| _Montant : {montant}_, _Montant : aucun_            | amount entry spoken label                                 |
| _Rechercher une ligne_                              | line picker search placeholder                            |
| _Aucune ligne pour « {recherche} »_                 | line picker empty search                                  |
| _{n} lignes_                                        | spoken search result count                                |
| _Ligne_                                             | line picker group label                                   |
| _Ajouter une étiquette_                             | tags field placeholder                                    |
| _Suivant_                                           | keypad tall key, screen 1                                 |
| _C’était quoi ?_                                    | screen 2 title and search field placeholder               |
| _Créer « {nom} »_                                   | screen 2 row for a new name                               |
| _Ligne…_                                            | button on the _Créer_ row                                 |
| _Sans nom, hors plan_                               | screen 2 last row                                         |
| _Toutes les lignes_                                 | screen 2 link after the matches, line sheet title         |
| _Note_, _Ajouter une note_                          | options chip, its field (the description)                 |
| _{ligne} : reste {montant}_                         | snackbar, row trailing (_reste {montant}_)                |
| _{ligne} : {montant} de dépassement_                | snackbar over the line's plan                             |
| _{nom} enregistrée_, _{nom} enregistré_             | snackbar, a named expense or refund / income with no line |
| _Enregistrer_                                       | spoken action ending a screen 2 row                       |
| _Changer l’émoji_                                   | screen 2 row long-press action, emoji button              |
| _Récents_                                           | emoji sheet section                                       |
| _Rechercher un émoji_                               | emoji sheet search placeholder                            |
| _Aucun émoji pour « {recherche} »_                  | emoji sheet empty search                                  |
| _Solde négatif_                                     | balance correction switch                                 |

#### Pots, accounts, loans, transfers

| French                                                                                                  | Where                                                                                 |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| _{montant} par mois_, _{montant} par an_, _{montant} par semaine_                                       | pot tile, loans, subscriptions; weekly line meta in Plan (_35 € par semaine_)         |
| _à ce rythme {montant} en {mois}_                                                                       | pot projection                                                                        |
| _à ce rythme objectif atteint en {mois}_                                                                | pot projection, ahead                                                                 |
| _Objectif atteint_                                                                                      | pot tile                                                                              |
| _({montant} sur {montant}) (prélevé en {mois})_ pattern: _116,68 € sur 350 € (prélevé en juillet)_      | provision tile                                                                        |
| _Voir le virement à faire_                                                                              | pot tile action                                                                       |
| _par défaut_ (_Compte courant, par défaut_)                                                             | default account meta                                                                  |
| _{n} poches_                                                                                            | savings account meta                                                                  |
| _Plus d’actions pour {nom}_                                                                             | overflow menu label                                                                   |
| _fin en {mois année}_ (as a standalone segment)                                                         | loan meta                                                                             |
| _{n} paiements restants_                                                                                | loan with unknown start                                                               |
| _Dernier paiement en {mois}_                                                                            | instalment (its own line)                                                             |
| _dernier paiement en {mois}_                                                                            | loan meta in its last payment month: _216 € par mois, dernier paiement en mars_       |
| _Remboursé_                                                                                             | paid-off loan                                                                         |
| _Terminé en {mois}_                                                                                     | finished instalment                                                                   |
| _Déjà payé_                                                                                             | instalment                                                                            |
| _De la poche {nom} vers le compte courant_, _Du compte courant vers la poche {nom}_                     | pending transfer direction, spoken                                                    |
| _Depuis le {jour} {mois court}_                                                                         | pending transfer age                                                                  |
| _Poche {poche} vers {compte}_, _{compte} vers Poche {poche}_                                            | pending transfer row, title (_Poche Voyage vers Compte courant_)                      |
| _Pour {dépense}, payé avec la poche_                                                                    | pending transfer row, why: from a pot payment (`{dépense}` is the expense's row name) |
| _Reste de {mois}, mis de côté à la clôture_                                                             | pending transfer row, why: leftover sent to a pot                                     |
| _Pour couvrir {mois}_                                                                                   | pending transfer row, why: a pot covering a month                                     |
| _{pourquoi} · depuis le {jour} {mois court}_                                                            | pending transfer row, why then age, lower case after the dot                          |
| _Ignorer_                                                                                               | pending transfer row and Home banner button; Android swipe reveal                     |
| _Virement à faire, {montant} prévus, de {source} vers {destination}, pour {dépense}, depuis le {date}._ | pending transfer row, spoken (adds the why)                                           |

#### Months, sync, ahead, grid

| French                                            | Where                                                                           |
| ------------------------------------------------- | ------------------------------------------------------------------------------- |
| _Choisir un mois_                                 | month heading hint, and the title of the month list sheet opened from it        |
| _en cours_, _mois en cours_                       | spoken month state                                                              |
| _à venir_                                         | spoken month state for a future month, in the month heading's label             |
| _Synchronisation_                                 | web sidebar item and rail status                                                |
| _Synchronisation…_                                | sync status while sending, spoken (in 06-motion-haptics)                        |
| _Pas encore envoyées_                             | sync sheet title (rows say _Pas encore envoyée_)                                |
| _Le plan dépasse les revenus de {montant}._       | negative margin (from 08-data-viz)                                              |
| _{pot} atteint {montant}_, _{nom} terminé_        | projection chips (from 08-data-viz)                                             |
| _Revenus {montant}_, _Dépenses prévues {montant}_ | coming month row; spoken _revenus {montant} prévus, dépenses prévues {montant}_ |
| _Montants en €, arrondis à l’euro_                | year grid caption                                                               |

#### Month close and moving money

| French                                                                                 | Where                                           |
| -------------------------------------------------------------------------------------- | ----------------------------------------------- |
| _{montant} de moins que prévu_                                                         | close line row                                  |
| _Comme prévu_                                                                          | close line row                                  |
| _{montant} reportés sur {mois}_                                                        | rollover at close                               |
| _{montant} en moins sur {mois}_                                                        | overspent rollover at close                     |
| _Différence_                                                                           | close table column (web)                        |
| _Que faire des {montant} ?_                                                            | leftover choice title                           |
| _Comment couvrir ces {montant} ?_                                                      | leftover choice title, negative leftover        |
| _Un virement à faire du compte courant vers la poche._                                 | leftover option                                 |
| _Un virement à faire de la poche vers le compte courant._                              | leftover option                                 |
| _{montant} de plus à dépenser en {mois}._                                              | keep, positive                                  |
| _{montant} de moins à dépenser en {mois}._                                             | keep, negative                                  |
| _La poche {nom} contient {montant}. Les {montant} restants seront gardés pour {mois}._ | cover with a short pot                          |
| _Mis dans la poche {poche}, virement ignoré : l’argent est resté sur {compte}._        | closed month summary, leftover transfer ignored |
| _Couvert par la poche {poche}, virement ignoré : la poche a gardé son argent._         | closed month summary, cover transfer ignored    |

#### Schedules, subscriptions, setup

| French                                                                                                                                                                  | Where                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| _versé le {jour}_                                                                                                                                                       | schedule summary, savings                                                                            |
| _Chaque {jour}_: _Chaque lundi_, _Chaque mardi_, _Chaque mercredi_, _Chaque jeudi_, _Chaque vendredi_, _Chaque samedi_, _Chaque dimanche_                               | schedule summary, frequency of a weekly line with a day (no day: _Chaque semaine_)                   |
| _en {mois}_, _en janvier, avril, juillet et octobre_                                                                                                                    | schedule summary months                                                                              |
| _à partir de {mois}_, _jusqu’à {mois}_, _de {mois} à {mois}_                                                                                                            | schedule bounds                                                                                      |
| _le 1er_                                                                                                                                                                | day 1                                                                                                |
| _{n} abonnements_                                                                                                                                                       | subscription totals                                                                                  |
| _({montant} par mois)_                                                                                                                                                  | non-monthly subscription                                                                             |
| _tous les 2 mois ({montant} par mois)_, _tous les 3 mois (…)_, _tous les 6 mois (…)_; _une fois_ (no monthly part)                                                      | subscription unit, other frequencies                                                                 |
| _Demain_, then _Le {jour}_ (_Le 12_) from the day after tomorrow                                                                                                        | Upcoming row relative due date (no _Dans [n] jours_: Home's wireframe shows _Le 12_ two days ahead)  |
| _Clôturé, couvert par la poche [poche]_                                                                                                                                 | closed hero status, negative leftover covered from a pot                                             |
| _1 opération n’a pas pu être envoyée._, _1 dépense_, _[montant] pour 1 jour_                                                                                            | singular of _[n] opérations n’ont pas pu être envoyées._, _[n] dépenses_, _[montant] pour [n] jours_ |
| _Aujourd’hui, automatique_                                                                                                                                              | Upcoming row, an automatic item due today that the phone hasn't seen logged yet                      |
| _Calculé sur les 12 prochains mois_; at phone width with ending subscriptions: _Calculé sur les 12 prochains mois ([ligne] jusqu’à [mois])_, several joined with commas | subscription totals note                                                                             |
| _Début du mois_, _Comptes_, _Poches_, _Groupes_, _Lignes_, _Avant Pocket_                                                                                               | setup step names (six)                                                                               |
| _Étape passée : {nom}_                                                                                                                                                  | setup spoken summary                                                                                 |
| _Reprendre les premiers pas_                                                                                                                                            | Home empty state (also in home.md)                                                                   |

### Screen copy

Strings used by the [screen specs](screens/README.md), by kind. Bracketed parts are filled in at runtime; each screen file shows them in context.

#### Navigation, titles and section headings

_Lignes_, _Poches_, _Prêts_, _Virements à faire_, _Comptes archivés_, _Lignes archivées_, _Historique_, _Paiements_, _Dans ce compte_, _Alimentée par_, _Sert à payer_, _Montants différents_, _Novembre en chiffres_, _Clôture de [mois]_, _À régler avant de clôturer_, _Où va ce reste ?_, _Hors plan à ranger_, _La semaine prochaine_, _Solde du compte courant_, _Cette semaine_, _Ce mois-ci_, _Dépenses par groupe_, _Entrées, dépenses et épargne par mois_, _Tous les mois_, _Budget_, _Rappels_, _Mes données_, _Compte_, _Revenus et charges_, _Déjà dépensé au quotidien_, _D’où vient ce chiffre_, _Plan de [mois]_, _Les mois à venir_ (title), _Début du mois_.

#### Buttons and actions

_Clôturer_, _Voir_, _Ajouter_, _Ajouter une ligne_, _Créer une poche_, _Corriger_, _Changer_, _Autoriser_, _Terminer_, _Fermer_, _Modifier_, _Déplacer_, _Monter_, _Descendre_, _Nouvelle ligne_, _Nouveau groupe_, _Ajouter un compte_, _Ajouter un prêt_, _Modifier la ligne_, _Modifier le groupe_, _Modifier la poche_, _Archiver la ligne_, _Supprimer la ligne_, _Archiver le groupe_, _Changer pour un mois_, _Mettre de côté chaque mois_, _Payer avec cette poche_, _Changer l’épargne_, _Corriger le reste à payer_, _Modifier la mensualité_, _C’est le même solde_, _Pas ce mois-ci_, _Enregistrer et ajouter_, _Enregistrer les modifications_, _Reprendre les premiers pas_, _Terminer plus tard_, _Passer_ (exists), _Effacer les filtres_, _Revenir à ce mois-ci_, _Revenir à [mois]_, _Voir le détail_, _Voir la clôture_, _Voir les mois à venir_, _Voir le plan de [mois]_, _Voir la projection_, _Voir la vue année_, _Voir les opérations_, _Voir les rapports_, _Voir dans les rapports_, _Voir tous les abonnements_, _Détailler par ligne_, _Plus d’options_, _Suivant_, _Créer « [nom] »_, _Ligne…_, _Ajouter une étiquette_, _Exporter toutes tes données_, _Réorganiser les groupes_.

#### Field labels and options

_Nom_, _Genre_, _Montant_, _Montant total_, _Icône_, _Couleur_, _Ligne_, _Compte_, _Type_, _De_, _Vers_, _Vers la poche_, _Nouvelle poche dans [compte]_ (set-aside pot picker), _Dans le compte_, _Poche_, _Solde aujourd’hui_, _Solde dans Pocket_, _Mensualité_, _Fin_, _Restants_, _Versé le_, _du mois_, _Sans fin_, _Premier mois_, _Mois_, _Premier paiement_, _Nombre de mois_, _Chaque paiement_, _Payé avec une poche_, _Pour quelle charge ?_, _À mettre de côté_, _depuis_, _Reste à payer affiché par ta banque_, _Le 1er du mois_, _Le [jour]_, _Un autre jour_, _Rappel du soir_, _Point de la semaine_ (setting row), _Clôture du mois_ (setting row), _Aujourd’hui_, _Hier_, _Autre date…_, _6 mois_, _12 mois_, _Rechercher une opération_, _[Filtre] : [valeur]_.

#### Figures and summaries

_Revenus attendus_, _Charges et épargne_, _Déjà dépensé_, _Dont avant Pocket_, _Reporté de [mois]_, _[montant] pour [n] jours_, _[n] jours restants cette semaine_, _[montant] sur [montant] ce mois-ci_, _[n] dépenses_, _Revenus prévus_, _Dépenses prévues_, _Marge prévue en [mois]_, _rien de prévu_ (month close, _Hors plan_'s plan), _Reporté sur [mois]_ (month close equation), _[montant] d’habitude_, _[montant] d’habitude, [montant] en [mois]_, _[montant] par semaine en [mois]_, _[montant] chaque semaine, soit [montant] en [mois]_, _[montant] chaque [jour], soit [montant] en [mois] ([n] [jours])_ (_35 € chaque mercredi, soit 140 € en décembre (4 mercredis)_, the line editor's sentence for a weekly line with a day), _[montant] tous les ans en [mois], payé par la provision_, _[montant] par mois_, _[montant] par an_, _[montant] par mois, fin en [mois année]_, _[n] poches_, _[n] paiements_, _[n] paiements de [montant], de [mois année] à [mois année]_, _[n] paiements : [n] de [montant] puis [montant], de [mois] à [mois année]_, _Déjà payé [montant]_, _Reste à payer [montant]_, _par défaut_, _Non attribué_, _dont [montant] à reprendre_, _[compte] : [montant], dont [montant] non attribués_, _Le [jour]_, _Tous les ans, en [mois]_, _Jusqu’à [mois année]_, _À partir de [mois]_, _Pour [mois], il faudrait [montant] par mois_, _Objectif de [mois] dépassé de [montant]_, _Il manquait [montant] en [mois]_, _Objectif atteint_, _Objectif [poche] atteint_, _Remboursé_, _Ajustement de [montant]_, _Ne compte pas dans le budget._, _Vérifié le [date]_, _Solde vérifié_, _[montant] dépensés cette semaine._, _dépensés du [jour] au [jour]_, _Reste à dépenser en [mois]_, _Reste à dépenser aujourd’hui_, _[montant] par jour jusqu’au [date]_, _[montant] reportés sur [mois]_, _[montant] restaient le [date], moins [montant] reportés sur [ligne]._, _Ajoute [montant] au reste à dépenser de [mois]._, _Retire [montant] du reste à dépenser de [mois]._, _[montant] de plus que le plan en [mois]._, _[montant] à mettre dans la poche [poche]_, _[poche] : [montant] sur [montant]_, _Mis dans la poche [poche]_, _Gardé pour [mois]_, _Clôturé, envoyé à la poche [poche]_, _Clôturé, gardé pour [mois]_, _Clôturé le [date]_, _[mois], clôturé_, _[mois], à clôturer_, _en cours_, _à clôturer_, _[montant] sur [montant] prévus, hors plan compris_, _Calculés à partir du plan._, _Ce mois-ci : [ligne] [montant]_, _Assurance auto payée par la provision_ (pattern: _[ligne] payée par la provision_), _Dernier paiement du [prêt]_, _Au rythme actuel, le prêt finirait en [mois année]._, _Synchronisé à [heure]_, _Serveur : [hôte]_, _À [heure], si rien n’est noté_, _[Jour] à [heure]_, _Le lendemain de la fin du mois_, _Le [jour] ([plage])_. Plan and setup step 5 (visual hierarchy audit, decided 11 December): _[montant] · en [mois]_ (a yearly line not due in the month: _29,99 € · en mars_); the line editor's month part after a semicolon, _[montant] en [mois], dont [montant] reportés de [mois]_ or _[montant] en [mois], montant différent pour ce mois_; the month override's result, _[ligne] : [montant] en [mois] au lieu de [montant]_ (_Loyer : 820 € en janvier au lieu de 780 €_), and its weekly field label _En plus ou en moins en [mois]_; setup step 5's margin below zero, _[montant] de plus que les revenus prévus_ in place of a signed figure (audit S4).

#### Operation details and meta

_Dépense hors plan, [date]_ / _Remboursement hors plan, [date]_ (transaction detail, under the amount of a named expense with no line: _Dépense hors plan, mercredi 9 décembre_), _Virement vers [poche]_, _Virement depuis [compte]_, _Payée avec la poche [poche]_, _Épargne : [ligne], [mois]_, _Enregistrée toute seule le [date]_, _Ajoutée le [date] à [heure]_, _Ajoutée après clôture_, _Pas encore envoyée_, _Pas envoyée_, _Créé par la clôture de [mois]_, _Rangée dans [ligne]_, _Ranger dans_, _Fait [jour] à [heure]_, _Étape [n] sur [n]_, _[n] sur [n]_.

#### Sentences, hints and empty states

_Aucune ligne pour l’instant. La dépense sera hors plan._, _Aucune dépense courante prévue._, _Ton plan est vide_, _Rien de prévu pour l’instant_, _Rien dépensé cette semaine._, _Rien à ranger cette semaine._, _Rien de prévu la semaine prochaine._, _Rien à répartir ce mois-ci._, _Donne-leur une ligne si tu veux._, _Un virement à faire sera créé._, _Un virement à faire sera créé depuis la poche._, _Le mois sera verrouillé. Tu pourras le rouvrir si besoin._, _Choisis où va le reste._, _Crée d’abord une poche_, _Inclut ce qui s’est passé avant Pocket._, _[mois] est clôturé : ses montants ne changeront pas._, _[mois] est terminé._, _Clôture d’abord [mois]._, _[mois] se termine le [date]._, _[n] lignes ne commencent qu’en [mois]_, _Le plan dépasse les revenus de [montant]._, _La provision ne couvre que [montant] de [ligne]. Les [montant] restants comptent dans [mois]._, _La dépense comptera dans le budget de [mois]._, _La poche est vide_, _Ajoute d’abord un compte épargne pour créer une poche._, _Sans revenu prévu, le reste à dépenser sera négatif._, _Une charge devient un abonnement avec le réglage « Abonnement »._, _La vue année se lit mieux sur un grand écran._, _Les rappels se règlent dans l’appli Android._, _Les notifications sont désactivées pour Pocket._, _Du [jour] au [jour] [mois] en [mois], du [jour] au [jour] en [mois]._, _Depuis tes premiers pas, [jour]._, _[n] opérations attendent d’être envoyées._, _[n] virements à faire_, _Pocket crée :_ (set-aside summary), _Pour être prêt en [mois] : [montant] par mois pendant [n] mois_, _Calcul du mois…_, _Préparation de l’export…_. _Choisis une ligne pour la modifier_ (web Plan's detail pane with no line selected).

#### Errors and offline

_Pas de connexion. Les premiers pas se font en ligne._, _Pas de connexion. Le plan se modifie en ligne._, _Pas de connexion. La clôture se fera en ligne._, _Disponible en ligne_, _Les poches dépassent le solde du [compte] de [montant]._, _L’export n’a pas abouti._

#### Dialogs

_Archiver « [groupe] » et ses [n] lignes ?_ (one line: _Archiver « [groupe] » et sa ligne ?_); _Changer le début du mois ?_ (copy under Flow copy, Confirmations).

#### Snackbars

_Virement enregistré_, _Revenu enregistré_ (both with _Annuler_), _Compte archivé_ (with _Annuler_). A plain edit has no snackbar and no undo ([Undo](patterns.md#undo)).

#### Screen titles and content descriptions

_Modifier la dépense_, _Modifier le revenu_, _Modifier le virement_, _Montant_, _Changer le genre_ (line editor, the collapsed _Genre_ row's button), _Genre : [genre]_, keypad keys _Virgule_, _Double zéro_, _Effacer_, _Tout effacer_.

#### Notification text variant

_[montant] dépensés cette semaine. [n] dépenses hors plan à ranger._ (the existing example with variables).

## Writing checklist

Before a string ships:

1. Is it the glossary term?
2. Does it lead with the number or the action?
3. Would it read the same to someone who just overspent? (No judgment.)
4. Is it under 60 characters for a snackbar, 40 for a button?
5. Are French typography rules applied (no-break spaces, `’`, `…`)?
