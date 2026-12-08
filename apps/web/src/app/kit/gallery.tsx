"use client";

import type { Cents, DateRange, IsoDate, MonthKey } from "@pocket/shared";
import { type ReactNode, useState } from "react";
import { EmptyState } from "@/ui/pocket/empty-state";
import { MoneyText } from "@/ui/pocket/money-text";
import { MonthSwitcher } from "@/ui/pocket/month-switcher";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { Button } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu } from "@/ui/system/menu";
import { MoneyField } from "@/ui/system/money-field";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { RadioGroup } from "@/ui/system/radio-group";
import { Select } from "@/ui/system/select";
import { SnackbarProvider, useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { TopAppBar } from "@/ui/system/top-app-bar";

// Every string below comes from docs/design/09-content.md; section headings
// name the components (a developer page, never shipped).

const range: DateRange = {
  start: "2026-12-05" as IsoDate,
  end: "2027-01-04" as IsoDate,
};

export function Gallery() {
  return (
    <SnackbarProvider>
      <NavigationShell banner={<OfflineBanner />}>
        <div className="mx-auto w-full max-w-[45rem] px-4 pb-20 min-[600px]:px-6 min-[840px]:px-8">
          <TopAppBar
            title="Plan"
            actions={
              <>
                <IconButton icon="autorenew" label="Abonnements" />
                <Menu
                  items={[
                    { label: "Modifier la ligne", icon: "edit" },
                    { label: "Archiver la ligne", icon: "archive" },
                    {
                      label: "Supprimer la ligne",
                      icon: "delete",
                      destructive: true,
                    },
                  ]}
                />
              </>
            }
          />
          <Sections />
        </div>
      </NavigationShell>
    </SnackbarProvider>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8 flex flex-col gap-3">
      <h2 className="text-title-medium text-on-surface">{title}</h2>
      {children}
    </section>
  );
}

function Sections() {
  const snackbar = useSnackbar();
  const [month, setMonth] = useState("2026-12" as MonthKey);
  const [name, setName] = useState("Courses");
  const [amount, setAmount] = useState<Cents | null>(15500);
  const [kind, setKind] = useState<"income" | "bill" | "spending" | "savings">(
    "spending",
  );
  const [frequency, setFrequency] = useState("weekly");
  const [automatic, setAutomatic] = useState(true);
  const [subscription, setSubscription] = useState(false);
  const [kept, setKept] = useState(true);
  const [dialog, setDialog] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <>
      <Section title="MonthSwitcher">
        <MonthSwitcher
          month={month}
          current={"2026-12" as MonthKey}
          min={"2026-07" as MonthKey}
          max={"2027-12" as MonthKey}
          range={month === "2026-12" ? range : undefined}
          onChange={setMonth}
        />
        <MonthSwitcher
          month={"2026-11" as MonthKey}
          current={"2026-12" as MonthKey}
          min={"2026-11" as MonthKey}
          max={"2027-12" as MonthKey}
          range={{
            start: "2026-11-05" as IsoDate,
            end: "2026-12-04" as IsoDate,
          }}
          closed
          onChange={() => {}}
        />
      </Section>

      <Section title="MoneyText">
        <div className="grid grid-cols-2 items-baseline gap-x-6 gap-y-2">
          <span className="text-body-large">Courses</span>
          <span className="text-end">
            <MoneyText cents={6430} />{" "}
            <span className="text-body-medium text-on-surface-variant">
              sur
            </span>{" "}
            <MoneyText cents={15500} style="pencil" size="small" />
          </span>
          <span className="text-body-large">Marge prévue</span>
          <MoneyText
            cents={58235}
            style="pencil"
            size="title"
            className="text-end"
          />
          <span className="text-body-large">Revenu enregistré</span>
          <MoneyText cents={240000} sign="always" className="text-end" />
          <span className="text-body-large">Ajustement</span>
          <MoneyText cents={-1240} className="text-end" />
          <span className="col-span-2 text-body-large">Déjà dépensé</span>
          <MoneyText cents={123456} size="display" className="col-span-2" />
        </div>
      </Section>

      <Section title="Button">
        <div className="flex flex-wrap gap-2">
          <Button>Enregistrer</Button>
          <Button variant="tonal" icon="add">
            Ajouter
          </Button>
          <Button variant="secondary">Exporter en CSV</Button>
          <Button variant="text">Annuler</Button>
          <Button loading>Enregistrer</Button>
          <Button disabled>Continuer</Button>
          <Button writes variant="tonal">
            Valider
          </Button>
        </div>
        <Button size="medium" fullWidth>
          Commencer
        </Button>
      </Section>

      <Section title="IconButton">
        <div className="flex flex-wrap gap-1">
          <IconButton icon="arrow_back" label="Retour" />
          <IconButton icon="close" label="Fermer" />
          <IconButton icon="search" label="Rechercher" />
          <IconButton icon="edit" label="Modifier" />
          <IconButton icon="check" label="Valider" variant="tonal" />
          <IconButton icon="chevron_right" label="Mois suivant" disabled />
        </div>
      </Section>

      <Section title="TextField, MoneyField">
        <TextField
          label="Nom"
          value={name}
          onChange={(e) => setName(e.target.value)}
          errorText={name.trim() ? null : "Donne un nom à cette ligne"}
        />
        <MoneyField
          label="Montant prévu"
          value={amount}
          onValueChange={(cents) => setAmount(cents)}
          supportingText={
            amount === null ? undefined : (
              <MoneyText cents={amount} style="pencil" size="caption" />
            )
          }
        />
        <TextField
          label="Mot de passe"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          defaultValue="mot-de-passe"
          errorText="Mot de passe incorrect"
          trailing={
            <IconButton
              icon={showPassword ? "visibility_off" : "visibility"}
              label={
                showPassword
                  ? "Masquer le mot de passe"
                  : "Afficher le mot de passe"
              }
              noTooltip
              onClick={() => setShowPassword((v) => !v)}
            />
          }
        />
        <TextField
          label="Description (facultatif)"
          hint="Ajouter une description"
        />
        <TextField label="Solde dans Pocket" disabled defaultValue="1 234,56" />
      </Section>

      <Section title="Select">
        <Select
          label="Fréquence"
          value={frequency}
          onChange={(e) => setFrequency(e.target.value)}
          options={[
            { value: "monthly", label: "Tous les mois" },
            { value: "weekly", label: "Chaque semaine" },
            { value: "yearly", label: "Tous les ans" },
          ]}
          errorText={
            frequency === "weekly" && kind !== "spending"
              ? "Seule une dépense courante peut se prévoir par semaine"
              : null
          }
        />
      </Section>

      <Section title="RadioGroup">
        <RadioGroup
          legend="Genre"
          value={kind}
          onChange={setKind}
          options={[
            { value: "income", label: "Revenu", icon: "south_west" },
            { value: "bill", label: "Charge", icon: "receipt" },
            {
              value: "spending",
              label: "Dépense courante",
              icon: "shopping_basket",
            },
            { value: "savings", label: "Épargne", icon: "savings" },
          ]}
        />
      </Section>

      <Section title="Switch, Checkbox">
        <Switch
          label="Automatique"
          supportingText="Enregistré tout seul le jour prévu."
          checked={automatic}
          onChange={setAutomatic}
        />
        <Switch
          label="Abonnement"
          checked={subscription}
          onChange={setSubscription}
        />
        <Switch label="Rappel du soir" checked disabled onChange={() => {}} />
        <Checkbox
          label="Logement"
          checked={kept}
          onChange={setKept}
          trailing={<IconButton icon="edit" label="Modifier" />}
        />
        <Checkbox label="Sorties" checked={false} onChange={() => {}} />
      </Section>

      <Section title="Dialog, Snackbar">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Supprimer la ligne
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              snackbar.show("Ligne archivée", {
                label: "Annuler",
                onAction: () => {},
              })
            }
          >
            Archiver la ligne
          </Button>
          <Button
            variant="secondary"
            onClick={() => snackbar.show("Juillet clôturé")}
          >
            Clôturer juillet
          </Button>
        </div>
        <Dialog
          open={dialog}
          onClose={() => setDialog(false)}
          alert
          title="Archiver « Sorties » et ses 2 lignes ?"
          actions={
            <>
              <Button variant="text" autoFocus onClick={() => setDialog(false)}>
                Annuler
              </Button>
              <Button variant="text" onClick={() => setDialog(false)}>
                Archiver le groupe
              </Button>
            </>
          }
        />
      </Section>

      <Section title="Icon">
        <div className="flex flex-wrap items-center gap-3 text-on-surface-variant">
          <Icon name="cottage" />
          <Icon name="shopping_cart" />
          <Icon name="savings" size={20} />
          <Icon name="bolt" size={18} />
          <Icon name="edit_note" filled />
          <Icon name="receipt_long" size={40} />
        </div>
      </Section>

      <Section title="EmptyState">
        <EmptyState
          icon="savings"
          title="Pas encore de poche"
          body="Une poche met de l’argent de côté pour un projet."
          action={<Button variant="tonal">Créer une poche</Button>}
        />
        <EmptyState
          variant="section"
          title="Aucune ligne dans ce groupe"
          action={<Button variant="text">Ajouter une ligne</Button>}
        />
      </Section>
    </>
  );
}
