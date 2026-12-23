// D14: the words of the locked Rapports, Clôture and Point de la semaine,
// and Add's _Sans nom_ emoji, once for both apps. Every expected string is the
// prototype's (docs/design/prototypes/rapports/app.js, cloture-point/app.js).
import { describe, expect, it } from "vitest";
import { NARROW_NBSP, NBSP } from "../format/money";
import { ADD_NONAME_COPY } from "./add-copy";
import { POINT_COPY } from "./checkin-copy";
import { CLOTURE_COPY } from "./close-copy";
import { REPORTS_COPY } from "./reports-copy";

const R = REPORTS_COPY;
const C = CLOTURE_COPY;
const P = POINT_COPY;

describe("REPORTS_COPY (Rapports lock)", () => {
  it("has the header, the reader and the pocket's sentences", () => {
    expect(R.title).toBe("Rapports");
    expect(R.back).toBe("Retour au plan");
    expect(R.reader).toBe("Mois");
    expect(R.backToAll).toBe("Revenir à tous les mois");
    expect(R.savedRange("juillet", "novembre")).toBe(
      "Épargné de juillet à novembre",
    );
    expect(R.savedRange("août", "novembre")).toBe("Épargné d’août à novembre");
    expect(R.savedIn("octobre")).toBe("Épargné en octobre");
    expect(R.perMonthShare("400 €", 16)).toBe(
      `400 € par mois, 16${NBSP}% de tes revenus`,
    );
    expect(R.monthShare(19, true)).toBe(
      `19${NBSP}% de tes revenus, ton meilleur mois`,
    );
    expect(R.monthShare(12, false)).toBe(`12${NBSP}% de tes revenus`);
    expect(R.current("300 €")).toBe("En cours, 300 € prévus");
    expect(R.notClosed("300 €")).toBe("Pas encore clôturé, 300 € prévus");
    expect(R.leftovers("592,40 €", true)).toBe(
      "dont 592,40 € de restes du mois",
    );
    expect(R.leftovers("126,40 €", false)).toBe(
      "dont 126,40 € de reste du mois",
    );
    expect(R.readerValue(null, "2 041 €")).toBe(
      "tous les mois clôturés, 2 041 € épargnés",
    );
    expect(R.readerValue("octobre", "531 €")).toBe("octobre, 531 € épargnés");
  });

  it("has the slip of a month to close and the first month", () => {
    expect(R.toClose("Novembre")).toBe("Novembre est à clôturer");
    expect(R.countsAfter).toBe("Il comptera ensuite ici");
    expect(R.close).toBe("Clôturer");
    expect(R.firstReport("décembre")).toBe(
      "Ton premier rapport arrive quand tu clôtures décembre",
    );
    expect(R.seeCurrent).toBe("Voir le mois en cours");
  });

  it("has the four bars, the usual and the sentence under them", () => {
    expect(R.where("2 580 €")).toBe("Où sont passés tes 2 580 €");
    expect(R.perMonth).toBe("par mois");
    expect(R.bars).toEqual({
      fixed: "À date fixe",
      everyday: "Au fil du mois",
      unplanned: "Hors plan",
      saved: "Épargné",
    });
    expect(R.usual("484 €")).toBe("d’habitude 484 €");
    expect(R.barLabel("Hors plan", "484 €", true, null)).toBe(
      "Hors plan, 484 € par mois",
    );
    expect(R.barLabel("Hors plan", "533,05 €", false, "484 €")).toBe(
      "Hors plan, 533,05 €, d’habitude 484 €",
    );
    expect(R.spent("2 156 €", "average")).toBe("2 156 € dépensés par mois");
    expect(R.spent("2 156 €", "closed")).toBe("2 156 € dépensés");
    expect(R.spent("1 200 €", "open")).toBe("1 200 € dépensés jusqu’ici");
    expect(R.keptFor("30 €", "décembre")).toBe("30 € gardés pour décembre");
    expect(R.cameFrom("60 €", "septembre")).toBe("60 € venaient de septembre");
    expect(R.cameFrom("60 €", "août")).toBe("60 € venaient d’août");
    // The owner's words (21 Dec, D16.37): it says what was spent.
    expect(R.overIncome("60 €")).toBe("60 € dépensés de plus que tes revenus");
    expect(
      R.foot(["2 156 € dépensés par mois", "30 € gardés pour décembre"]),
    ).toBe("2 156 € dépensés par mois, 30 € gardés pour décembre.");
    expect(R.leftoverRow).toBe("Restes du mois");
    expect(R.planned("155 €")).toBe("sur 155 €");
    expect(R.seeOperations).toBe("Voir les opérations");
    expect(R.seeMonth("octobre")).toBe("Voir octobre dans Activité");
  });

  it("has what wasn't planned, read over the months or in one", () => {
    expect(R.unplannedTitle).toBe("Ce qui n’était pas prévu");
    expect(R.marginShare(83)).toEqual({
      bold: `83${NBSP}% de ta marge`,
      rest: " y passe.",
    });
    expect(R.marginShare(120)).toEqual({
      bold: "",
      rest: "Plus que toute ta marge y passe.",
    });
    expect(R.oneOffs).toBe("Achats ponctuels");
    expect(R.oneOffsMeta(21, 5)).toBe("21 en 5 mois");
    expect(R.habitMeta(5, 5)).toBe("5 mois sur 5");
    expect(R.planButton("440 €")).toBe("Prévoir 440 € par mois");
    expect(R.inPlanFrom("440 €", "janvier")).toBe(
      "440 € par mois dans ton plan dès janvier.",
    );
    expect(R.notPlannedIn("octobre")).toBe("Pas prévu en octobre");
    expect(R.others(1)).toBe("1 autre");
    expect(R.others(2)).toBe("2 autres");
    expect(R.lateAdded("12 €")).toBe("Dont 12 € ajoutés après la clôture.");
  });

  it("has Prévoir's sheet and its snackbar; the surprises line is Imprévus", () => {
    expect(R.planOneOffsTitle).toBe("Prévoir les imprévus");
    expect(R.planTitle("Pharmacie")).toBe("Prévoir Pharmacie");
    expect(R.surprisesLine).toBe("Imprévus");
    expect(R.perMonthFrom("janvier")).toBe("Par mois, dès janvier");
    expect(R.less).toBe("Moins");
    expect(R.more).toBe("Plus");
    expect(R.marginMoves("582,35 €", "142,35 €")).toBe(
      "Ta marge prévue passe de 582,35 € à 142,35 €.",
    );
    expect(R.addToPlan).toBe("Ajouter au plan");
    expect(R.later).toBe("Plus tard");
    expect(R.closeSheet).toBe("Fermer");
    expect(R.plannedSnack("Imprévus", "440 €", "janvier")).toBe(
      "Imprévus, 440 € par mois dès janvier",
    );
    expect(R.undo).toBe("Annuler");
  });
});

describe("CLOTURE_COPY (Clôture lock)", () => {
  it("has the header, open and closed", () => {
    expect(C.title("novembre")).toBe("Clôturer novembre");
    expect(C.period(5, "novembre", 4, "décembre")).toBe(
      "Du 5 novembre au 4 décembre",
    );
    expect(C.period(1, "novembre", 30, "novembre")).toBe(
      "Du 1er novembre au 30 novembre",
    );
    expect(C.closedTitle("novembre")).toBe("Novembre");
    expect(C.closedOn(5, "décembre")).toBe("Clôturé le 5 décembre");
    expect(C.closedOn(1, "décembre")).toBe("Clôturé le 1er décembre");
    expect(C.close).toBe("Fermer");
    expect(C.back).toBe("Retour");
    expect(C.moreActions).toBe("Plus d’actions");
  });

  it("has the pocket: pencil, ink, over, and where the leftover went", () => {
    expect(C.shouldRemain).toBe("Il devrait rester");
    expect(C.remainOf("novembre")).toBe("Reste de novembre");
    expect(C.remainOf("avril")).toBe("Reste d’avril");
    expect(C.missed).toBe("Il a manqué");
    expect(C.marginPlanned("582,35 €")).toBe("sur 582,35 € de marge prévue");
    expect(C.allUsed).toBe("Tout a servi");
    expect(C.putIn("Voyage", null, "décembre", false)).toBe(
      "Mis dans ta poche Voyage",
    );
    expect(C.putIn("Voyage", "6,40 €", "décembre", false)).toBe(
      "Mis dans ta poche Voyage, 6,40 € pour décembre",
    );
    expect(C.putIn("Voyage", "50 €", "décembre", true)).toBe(
      "Pris dans ta poche Voyage, 50 € sur décembre",
    );
    expect(C.catchUp("décembre")).toBe("À rattraper en décembre");
    expect(C.keptFor("décembre")).toBe("Gardé pour décembre");
    expect(C.split).toEqual({
      fixed: "À date fixe",
      everyday: "Au fil du mois",
      savings: "Épargne",
      unplanned: "Hors plan",
    });
    expect(C.income).toBe("tes revenus");
    expect(
      C.splitLabel(["À date fixe 1 185,48 €", "Épargne 329,17 €"], "2 580 €"),
    ).toBe("À date fixe 1 185,48 €, Épargne 329,17 €, sur 2 580 € de revenus");
  });

  it("has the slips: one bill, several, and the leftover", () => {
    expect(C.slipBills(5)).toBe("5 à confirmer");
    expect(C.slipLeftover("over")).toBe("Ce qui manque");
    expect(C.slipLeftover("left")).toBe("Le reste du mois");
    expect(C.slipLeftover("none")).toBe("Clôturer");
    expect(C.due("le 10 novembre")).toBe("Prévue le 10 novembre, à confirmer");
    expect(C.validate("68 €")).toBe("Valider 68 €");
    expect(C.otherAmount).toBe("Autre montant");
    expect(C.notPaidIn("novembre")).toBe("Pas payée en novembre");
    expect(C.billsTitle).toBe(`Tu as bien payé ça${NARROW_NBSP}?`);
    expect(C.billsSub).toBe("Décoche ce qui n’est pas passé");
    expect(C.changeAmount("Téléphone", "15,99 €")).toBe(
      "Téléphone, 15,99 €, changer le montant",
    );
    expect(C.validateBills(5, 5)).toBe("Valider les 5");
    expect(C.validateBills(1, 5)).toBe("Valider celle-là");
    expect(C.validateBills(3, 5)).toBe("Valider ces 3");
    expect(C.validateBills(0, 5)).toBe("Rien n’est passé");
  });

  it("says which bills stay as answered when undoing a half-done Valider les N fails (D14 XV2)", () => {
    expect(C.rollbackFailed(["Loyer"], [])).toBe(
      `Tout n’a pas pu être annulé${NBSP}: Loyer reste validée.`,
    );
    expect(C.rollbackFailed(["Loyer", "Électricité", "Box"], [])).toBe(
      `Tout n’a pas pu être annulé${NBSP}: Loyer, Électricité et Box restent validées.`,
    );
    expect(C.rollbackFailed([], ["Box"])).toBe(
      `Tout n’a pas pu être annulé${NBSP}: Box reste non payée.`,
    );
    expect(C.rollbackFailed(["Loyer"], ["Box", "Eau"])).toBe(
      `Tout n’a pas pu être annulé${NBSP}: Loyer reste validée, Box et Eau non payées.`,
    );
    expect(C.rollbackFailed(["Loyer", "Électricité"], ["Box"])).toBe(
      `Tout n’a pas pu être annulé${NBSP}: Loyer et Électricité restent validées, Box non payée.`,
    );
  });

  it("has the sharing slip", () => {
    expect(C.nothingLeft).toBe("Il ne reste rien à répartir");
    expect(C.closeMonth("novembre")).toBe("Clôturer novembre");
    expect(C.whereTo("126,40 €")).toBe(`Où vont les 126,40 €${NARROW_NBSP}?`);
    expect(C.whereFrom("150 €")).toBe(`Où prendre les 150 €${NARROW_NBSP}?`);
    expect(C.whereToGroup).toBe("Où va le reste");
    expect(C.whereFromGroup).toBe("Où prendre ce qui manque");
    expect(C.inMonth("décembre")).toBe("En décembre");
    expect(C.perDay("4 €", false)).toBe("+4 € par jour");
    expect(C.perDay("4 €", true)).toBe("−4 € par jour");
    expect(C.restChange("6,40 €", false)).toBe("6,40 € de plus");
    expect(C.restChange("6,40 €", true)).toBe("6,40 € de moins");
    expect(C.potLabel("Voyage", "1 799,99 €")).toBe("Voyage, 1 799,99 €");
    expect(C.goal("3 000 €")).toBe("sur 3 000 €");
    expect(C.less).toBe("Moins");
    expect(C.more).toBe("Plus");
    expect(C.shareTitle).toBe("Montant pour la poche");
    expect(C.noChoice).toBe("Choisis d’abord une poche ou décembre");
  });

  it("has the month in detail, the late change and the closed month", () => {
    expect(C.detailTitle("novembre")).toBe("Novembre en détail");
    expect(C.incomeRow).toBe("Revenus");
    expect(C.carriedTo("décembre")).toBe("Reporté sur décembre");
    expect(C.notThisMonth).toBe("pas ce mois-ci");
    expect(C.carries("30 €", "décembre")).toBe("30 € passent en décembre");
    expect(C.toConfirm).toBe("à confirmer");
    expect(C.late("Pharmacie", "12 €", "8 décembre", "décembre")).toBe(
      `Pharmacie, 12 €, ajoutée le 8 décembre${NBSP}: comptée en décembre.`,
    );
    expect(C.toMove("126,40 €", false)).toBe("126,40 € à virer dans la poche");
    expect(C.toMove("50 €", true)).toBe("50 € à virer sur ton compte");
    expect(C.done).toBe("C’est fait");
    expect(C.potGoal("Voyage", "3 000 €")).toBe("Voyage, sur 3 000 €");
    expect(C.seeReports).toBe("Voir dans les rapports");
    expect(C.seeCurrent).toBe("Voir le mois en cours");
    expect(C.seeBlocking).toBe("Voir");
  });

  it("has the reopen menu and sheet, the amount sheet and the snackbars", () => {
    expect(C.reopen("novembre")).toBe("Rouvrir novembre");
    expect(C.reopenTitle("novembre")).toBe(`Rouvrir novembre${NARROW_NBSP}?`);
    expect(C.reopenBody("126,40 €")).toBe(
      "Le virement de 126,40 € est annulé et le reste est recalculé.",
    );
    expect(C.reopenBody(null)).toBe("Le reste est recalculé.");
    expect(C.reopenButton).toBe("Rouvrir");
    expect(C.cancel).toBe("Annuler");
    expect(C.paidTitle("Électricité")).toBe("Montant payé, Électricité");
    expect(C.amountField).toBe("Montant en euros");
    expect(C.diffPlanned("3,20 €", true)).toBe("3,20 € de plus que prévu");
    expect(C.diffPlanned("3,20 €", false)).toBe("3,20 € de moins que prévu");
    expect(C.validateButton).toBe("Valider");
    expect(C.erase).toBe("Effacer");
    expect(C.closedSnack("novembre", "126,40 €")).toBe(
      "Novembre clôturé, 126,40 € à virer",
    );
    expect(C.closedSnack("novembre", null)).toBe("Novembre clôturé");
    expect(C.paidSnack("Électricité", "68 €")).toBe("Électricité, 68 €");
    expect(C.notPaidSnack("Électricité", "novembre")).toBe(
      "Électricité, pas en novembre",
    );
    expect(C.movedSnack("126,40 €", "Voyage")).toBe(
      "126,40 € dans ta poche Voyage",
    );
    expect(C.movedSnack("50 €", null)).toBe("50 € sur ton compte courant");
  });
});

describe("POINT_COPY (Point de la semaine lock)", () => {
  it("has the header and the balance slip", () => {
    expect(P.title).toBe("Point de la semaine");
    expect(P.period(7, 13, "décembre")).toBe("Du 7 au 13 décembre");
    expect(P.period(1, 7, "décembre")).toBe("Du 1er au 7 décembre");
    expect(P.doneAt("dimanche", "19:05")).toBe("Fait dimanche à 19:05");
    expect(P.balanceSlip).toBe("Compte courant");
    expect(P.balanceTitle).toBe(`Ta banque affiche ce solde${NARROW_NBSP}?`);
    expect(P.balanceSub).toBe("Compte courant, dans Pocket");
    expect(P.yes).toBe("Oui");
    expect(P.fix).toBe("Non, corriger");
    expect(P.later).toBe("Plus tard");
  });

  it("has a purchase's slip, its chips and Laisser hors plan", () => {
    expect(P.purchaseSub("Mercredi", 10, null)).toBe(
      "Mercredi 10, pas dans ton plan",
    );
    expect(P.purchaseSub("Samedi", 12, "en espèces")).toBe(
      "Samedi 12, en espèces, pas dans ton plan",
    );
    expect(P.purchaseSub("Lundi", 1, null)).toBe(
      "Lundi 1er, pas dans ton plan",
    );
    expect(P.fileIn).toBe("Ranger dans");
    expect(P.lineLeft("78,20 €")).toBe("reste 78,20 €");
    expect(P.lineOver).toBe("dépassé");
    expect(P.keep).toBe("Laisser hors plan");
  });

  it("has the pocket, its day reader and the lists under it", () => {
    expect(P.spentWeek).toBe("Dépensé cette semaine");
    expect(P.spentOn("mardi", 9)).toBe("Dépensé mardi 9");
    expect(P.toSort("10,30 €")).toBe("10,30 € à ranger");
    expect(P.remaining).toBe("reste à dépenser");
    expect(P.perDay).toBe("par jour");
    expect(P.backToWeek).toBe("Revenir à la semaine");
    expect(P.dayReader).toBe("Jour");
    expect(P.readerValue(null, "199,40 €")).toBe("toute la semaine, 199,40 €");
    expect(P.readerValue("mardi", "86 €")).toBe("mardi, 86 €");
    expect(P.dayTitle("Mardi", 9, "décembre")).toBe("Mardi 9 décembre");
    expect(P.nothingSpent).toBe("Rien dépensé.");
    expect(P.toSortTag).toBe("à ranger");
    expect(P.unplannedTag).toBe("hors plan");
    expect(P.purchases).toBe("Tes achats");
    expect(P.weekBudget).toBe("Budget de la semaine");
    expect(P.ofBudget("34,50 €", "35 €")).toBe("34,50 € sur 35 €");
    expect(P.overBy("8 €")).toBe("8 € de plus");
    expect(P.left("0,50 €")).toBe("reste 0,50 €");
    expect(P.nextWeek).toBe("La semaine prochaine");
    expect(P.automatic).toBe("automatique");
    expect(P.willRemain("1 286,67 €")).toBe(
      "Il restera 1 286,67 € sur ton compte courant.",
    );
    expect(P.nothingPlanned).toBe("Rien de prévu.");
  });

  it("has the correction sheet and the snackbars", () => {
    expect(P.fixTitle).toBe("Ta banque affiche");
    expect(P.inPocket("1 395,16 €")).toBe(`Dans Pocket${NBSP}: 1 395,16 €`);
    expect(P.diffPocket("8,50 €", true)).toBe(
      "8,50 € de moins que dans Pocket",
    );
    expect(P.diffPocket("8,50 €", false)).toBe(
      "8,50 € de plus que dans Pocket",
    );
    expect(P.same).toBe("Le même que dans Pocket");
    expect(P.fixButton).toBe("Corriger le solde");
    expect(P.filed("Pharmacie", "Courses")).toBe("Pharmacie dans Courses");
    expect(P.kept("Pharmacie")).toBe("Pharmacie reste hors plan");
    expect(P.checked).toBe("Solde vérifié");
    expect(P.corrected("8,50 €")).toBe("Solde corrigé de 8,50 €");
  });
});

describe("ADD_NONAME_COPY (Add's Sans nom emoji, D14.7)", () => {
  it("says what the emoji is for, and that it isn't remembered", () => {
    expect(ADD_NONAME_COPY.title).toBe("Sans nom, hors plan");
    expect(ADD_NONAME_COPY.emojiTitle).toBe("Émoji de cette dépense");
    expect(ADD_NONAME_COPY.emojiSupporting).toBe(
      "Il s’affiche dans Activité. Il n’est pas retenu.",
    );
    expect(ADD_NONAME_COPY.emojiButton).toBe(
      "Émoji de cette dépense, Sans nom, hors plan",
    );
    expect(ADD_NONAME_COPY.withEmoji("🍕")).toBe("Hors plan · avec 🍕");
    expect(ADD_NONAME_COPY.withoutEmoji).toBe("Hors plan");
    expect(ADD_NONAME_COPY.chooseAction).toBe("Choisir l’émoji");
  });
});
