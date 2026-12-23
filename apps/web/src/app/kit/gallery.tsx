"use client";

import {
  type Cents,
  EXPENSE_TIMINGS,
  type ExpenseTiming,
  type IsoDate,
  LINE_GENRES,
  type LineGenre,
  type MonthKey,
  type MonthStartRule,
  NARROW_NBSP,
  OBJECTS_COPY,
  TIMING_LEGEND,
} from "@pocket/shared";
import type { GroupColor } from "@pocket/tokens";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useState } from "react";
import { MonthCapsule } from "@/ui/bars/month-capsule";
import {
  MonthHeading,
  type MonthNav,
  monthSteps,
} from "@/ui/bars/month-heading";
import { EmptyState } from "@/ui/pocket/empty-state";
import { useLeaveGuard } from "@/ui/pocket/leave-guard";
import { MoneyText } from "@/ui/pocket/money-text";
import { OfflineBanner } from "@/ui/pocket/offline-banner";
import { AddButton } from "@/ui/system/add-button";
import { Button, buttonClasses } from "@/ui/system/button";
import { Checkbox } from "@/ui/system/checkbox";
import { Chip } from "@/ui/system/chip";
import { cx } from "@/ui/system/cx";
import { DateField } from "@/ui/system/date-field";
import { Dialog } from "@/ui/system/dialog";
import { FormError } from "@/ui/system/form-error";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import { Menu } from "@/ui/system/menu";
import { MoneyField } from "@/ui/system/money-field";
import { NavigationShell } from "@/ui/system/navigation-shell";
import { NotesField } from "@/ui/system/notes-field";
import { PocketShape } from "@/ui/system/pocket-shape";
import { RadioGroup } from "@/ui/system/radio-group";
import { SearchField } from "@/ui/system/search-field";
import { SegmentedButtons } from "@/ui/system/segmented-buttons";
import { Select } from "@/ui/system/select";
import { SnackbarProvider, useSnackbar } from "@/ui/system/snackbar";
import { Switch } from "@/ui/system/switch";
import { TextField } from "@/ui/system/text-field";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { ObjectsSections, TestPurchase } from "./objects";
import type { ObjectsData } from "./objects-data";

const GENRE_ICONS = {
  income: "south_west",
  expense: "receipt",
  savings: "savings",
} as const;

// Every string below comes from docs/design/09-content.md; section headings
// and the state captions name components and states (a developer page,
// never shipped). Hover, focus and pressed are held with the same classes
// the live states use, so each state can be checked without a pointer.

/** Budget months start on the 5th (the example world). */
const RULES: MonthStartRule[] = [
  { fromMonth: "2026-07" as MonthKey, startDay: 5 },
];

export function Gallery({ objects }: { objects: ObjectsData }) {
  const [adds, setAdds] = useState(0);
  const [testing, setTesting] = useState(false);
  return (
    <SnackbarProvider>
      <NavigationShell
        banner={<OfflineBanner />}
        onAdd={() => setAdds((n) => n + 1)}
        offers={[
          {
            id: "test-purchase",
            label: OBJECTS_COPY.test,
            icon: "shopping_bag",
            onChoose: () => setTesting(true),
          },
        ]}
      >
        <div data-kit-adds={adds} />
        <div className="mx-auto w-full max-w-[45rem] px-4 pb-28 medium:px-6 expanded:px-8">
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
          <ObjectsSections data={objects} />
        </div>
      </NavigationShell>
      <TestPurchase
        data={objects}
        open={testing}
        onClose={() => setTesting(false)}
      />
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

/** A caption over one state of a control. */
function State({
  name,
  children,
  className,
}: {
  name: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-start gap-2", className)}>
      <span className="text-label-small text-on-surface-variant">{name}</span>
      {children}
    </div>
  );
}

// The classes the live states use, held on (state-layer § hover, focus).
const HOVER = "before:opacity-(--state-layer-hover)";
const FOCUS =
  "outline-2 outline-offset-2 outline-primary before:opacity-(--state-layer-focus)";

/**
 * The home hero (rebrand § The hero), on the example world's day: the Encre
 * pocket card, the number upright in ink on a full Surligneur swipe that is
 * always wider and taller than it. The number scales with the card down to
 * the hero style's minimum size and never wraps.
 */
function HeroPreview() {
  return (
    <PocketShape
      tone="brand"
      topRadius={16}
      depth={56}
      className="flex flex-col items-start gap-3 px-6 pt-6 pb-16 [container-type:inline-size]"
    >
      <p className="text-title-medium text-on-brand">Reste à dépenser</p>
      <p className="relative isolate ms-2 whitespace-nowrap">
        {/* The highlighter, tilted, with hand-drawn corners. */}
        <span
          aria-hidden
          className="absolute -inset-x-3 -inset-y-1 -z-10 -rotate-2 bg-hero-swipe [border-radius:0.5rem_0.9rem_0.6rem_1rem/0.8rem_0.5rem_0.9rem_0.6rem]"
        />
        <span aria-hidden className="text-on-hero-swipe">
          <span
            className="text-amount-hero"
            style={{
              fontSize:
                "clamp(var(--text-amount-hero--min-font-size), 20cqi, var(--text-amount-hero))",
              lineHeight: 1.05,
            }}
          >
            785
          </span>
          <span
            className="text-amount-hero-cents"
            style={{
              fontSize:
                "clamp(calc(var(--text-amount-hero--min-font-size) / 2), 10cqi, var(--text-amount-hero-cents))",
              lineHeight: 1.05,
            }}
          >
            ,65 €
          </span>
        </span>
        <span className="sr-only">785 euros 65</span>
      </p>
      <p className="text-body-medium text-brand-pencil">Jeudi 10 décembre</p>
    </PocketShape>
  );
}

function Sections() {
  const snackbar = useSnackbar();
  const [folded, setFolded] = useState(false);
  const [arrival, setArrival] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [saveFailed, setSaveFailed] = useState(true);
  useLeaveGuard(dirty);
  const [month, setMonth] = useState("2026-12" as MonthKey);
  const [name, setName] = useState("Courses");
  const [amount, setAmount] = useState<Cents | null>(15500);
  const [genre, setGenre] = useState<LineGenre>("expense");
  const [timing, setTiming] = useState<ExpenseTiming>("flowing");
  const [frequency, setFrequency] = useState("weekly");
  const [automatic, setAutomatic] = useState(true);
  const [subscription, setSubscription] = useState(false);
  const [kept, setKept] = useState(true);
  const [dialog, setDialog] = useState(false);
  const [date, setDate] = useState<IsoDate | null>("2026-12-10" as IsoDate);
  const [search, setSearch] = useState("vétérinaire");
  const [notes, setNotes] = useState("Cadeau");
  const [day, setDay] = useState("Aujourd’hui");
  const [span, setSpan] = useState<"6" | "12">("12");

  return (
    <>
      <Section title="MonthHeading, MonthCapsule (bars)">
        {(
          [
            ["Current, past, closed (the capsule steps)", month],
            ["Closed, changed after closing", "2026-10"],
            ["Future", "2027-02"],
          ] as const
        ).map(([caption, shown]) => {
          const nav: MonthNav = {
            month: shown as MonthKey,
            current: "2026-12" as MonthKey,
            min: "2026-07" as MonthKey,
            max: "2027-12" as MonthKey,
            today: "2026-12-10" as IsoDate,
            rules: RULES,
            closedMonths: [
              "2026-07",
              "2026-08",
              "2026-09",
              "2026-10",
            ] as MonthKey[],
            closed: shown < "2026-11",
            lateChange: shown === "2026-10" ? (-1200 as Cents) : null,
            onChange: shown === month ? setMonth : () => {},
          };
          return (
            <div key={caption} className="flex flex-col gap-1">
              <span className="text-label-small text-on-surface-variant">
                {caption}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex min-w-0 flex-1">
                  <MonthHeading nav={nav} variant="strip" />
                </div>
                <MonthCapsule {...monthSteps(nav)} onChange={nav.onChange} />
              </div>
            </div>
          );
        })}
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
          <MoneyText cents={240000} sign="ledger" className="text-end" />
          <span className="text-body-large">Ajustement</span>
          <MoneyText cents={-1240} className="text-end" />
          <span className="col-span-2 text-body-large">Déjà dépensé</span>
          <MoneyText cents={123456} size="display" className="col-span-2" />
        </div>
      </Section>

      <Section title="Hero (pocket card, swipe)">
        <HeroPreview />
      </Section>

      <Section title="Button">
        <div className="flex flex-wrap gap-2">
          <Button>Enregistrer</Button>
          <Button variant="secondary">Exporter en CSV</Button>
          <Button variant="tonal" icon="add">
            Ajouter
          </Button>
          <Button variant="text">Annuler</Button>
        </div>
        {(["primary", "secondary", "tonal", "text"] as const).map((variant) => (
          <div key={variant} className="flex flex-wrap items-end gap-3">
            <State name={`${variant} · rest`}>
              <Button variant={variant}>Enregistrer</Button>
            </State>
            <State name="hover">
              <Button variant={variant} className={HOVER}>
                Enregistrer
              </Button>
            </State>
            <State name="focus">
              <Button variant={variant} className={FOCUS}>
                Enregistrer
              </Button>
            </State>
            <State name="pressed">
              <span
                className={buttonClasses({
                  variant,
                  className:
                    "press-down before:opacity-(--state-layer-pressed)",
                })}
              >
                Enregistrer
              </span>
            </State>
            <State name="disabled">
              <Button variant={variant} disabled>
                Enregistrer
              </Button>
            </State>
            <State name="offline">
              <div data-offline="">
                <Button variant={variant} writes disabled>
                  Enregistrer
                </Button>
              </div>
            </State>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button loading>Enregistrer</Button>
          <Button writes variant="tonal">
            Valider
          </Button>
        </div>
        <Button size="medium" fullWidth>
          Commencer
        </Button>
      </Section>

      <Section title="AddButton">
        <div className="flex flex-wrap items-end gap-6">
          <State name="fab · rest">
            <AddButton
              placement="fab"
              label="Ajouter une dépense"
              onClick={() => {}}
            />
          </State>
          <State name="hover">
            <AddButton
              placement="fab"
              label="Ajouter une dépense"
              onClick={() => {}}
              className={HOVER}
            />
          </State>
          <State name="pressed">
            <AddButton
              placement="fab"
              label="Ajouter une dépense"
              onClick={() => {}}
              className="press-down"
            />
          </State>
          <State name="disabled">
            <AddButton placement="fab" label="Ajouter une dépense" />
          </State>
          <State name="compact · extended">
            <AddButton placement="fab" extended onClick={() => {}} />
          </State>
          <State name="compact · folded on scroll">
            <AddButton placement="fab" extended collapsed onClick={() => {}} />
          </State>
          <State name="toggle">
            <AddButton
              placement="fab"
              extended
              collapsed={folded}
              onClick={() => setFolded((f) => !f)}
            />
          </State>
        </div>
        <div className="grid max-w-62 gap-4">
          <State name="sidebar · rest" className="items-stretch">
            <AddButton placement="sidebar" label="Ajouter" onClick={() => {}} />
          </State>
          <State name="pressed" className="items-stretch">
            <AddButton
              placement="sidebar"
              label="Ajouter"
              onClick={() => {}}
              className="press-down"
            />
          </State>
          <State name="disabled" className="items-stretch">
            <AddButton placement="sidebar" label="Ajouter" />
          </State>
        </div>
      </Section>

      <Section title="PocketShape">
        <div className="flex flex-wrap gap-3">
          {(["brand", "object", "menthe", "abricot", "lilas"] as const).map(
            (tone: "brand" | "object" | GroupColor) => (
              <PocketShape
                key={tone}
                tone={tone}
                topRadius={13.5}
                depth={48}
                className="grid size-pocket-outline place-items-center"
              >
                <Icon name="savings" size={40} className="-mt-2" />
              </PocketShape>
            ),
          )}
        </div>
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
          label="Nom"
          defaultValue=""
          errorText="Donne un nom à cette ligne"
          trailing={<IconButton icon="close" label="Effacer" />}
        />
        <TextField
          label="Description (facultatif)"
          hint="Ajouter une description"
        />
        <TextField label="Solde dans Pocket" disabled defaultValue="1 234,56" />
      </Section>

      <Section title="Field states">
        <div className="grid gap-4 medium:grid-cols-2">
          <TextField label="Nom" defaultValue="Courses" />
          <TextField
            label="Nom"
            defaultValue="Courses"
            demoState={{ hovered: true }}
            supportingText="hover"
          />
          <TextField
            label="Nom"
            defaultValue="Courses"
            demoState={{ focused: true }}
            supportingText="focus"
          />
          <TextField
            label="Nom"
            defaultValue=""
            errorText="Donne un nom à cette ligne"
          />
          <TextField
            label="Nom"
            defaultValue=""
            errorText="Donne un nom à cette ligne"
            demoState={{ focused: true }}
          />
          <TextField label="Nom" defaultValue="Courses" disabled />
        </div>
        <MoneyField
          main
          label="Montant"
          value={7865}
          onValueChange={() => {}}
          demoState={{ focused: true }}
        />
      </Section>

      <Section title="DateField, SearchField, NotesField">
        <DateField
          label="Viré le"
          value={date}
          max={"2026-12-10" as IsoDate}
          onChange={setDate}
        />
        <SearchField
          label="Rechercher une opération"
          value={search}
          onChange={setSearch}
          onClear={() => setSearch("")}
        />
        <NotesField
          label="Description (facultatif)"
          value={notes}
          maxLength={200}
          onChange={setNotes}
        />
      </Section>

      <Section title="Chip, SegmentedButtons">
        <div className="flex flex-wrap gap-2">
          {(["Aujourd’hui", "Hier", "Autre date…"] as const).map((d) => (
            <Chip key={d} selected={day === d} onClick={() => setDay(d)}>
              {d}
            </Chip>
          ))}
          <Chip onRemove={() => {}}>courses bio</Chip>
          <Chip selected={false} disabled>
            Hier
          </Chip>
        </div>
        <SegmentedButtons
          className="self-start"
          label="Mois"
          value={span}
          onChange={setSpan}
          options={[
            { value: "6", label: "6 mois" },
            { value: "12", label: "12 mois" },
          ]}
        />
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
            frequency === "weekly" &&
            !(genre === "expense" && timing === "flowing")
              ? "Seule une dépense au fil du mois peut se prévoir par semaine"
              : null
          }
        />
      </Section>

      <Section title="Select (disabled)">
        <Select
          label="Fréquence"
          disabled
          value="monthly"
          options={[{ value: "monthly", label: "Tous les mois" }]}
        />
      </Section>

      <Section title="RadioGroup">
        <RadioGroup
          legend="Genre"
          value={genre}
          onChange={setGenre}
          options={LINE_GENRES.map((g) => ({
            ...g,
            icon: GENRE_ICONS[g.value],
          }))}
        />
        {genre === "expense" ? (
          <RadioGroup
            legend={TIMING_LEGEND}
            value={timing}
            onChange={setTiming}
            options={EXPENSE_TIMINGS}
          />
        ) : null}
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
        <Checkbox label="Sorties" checked disabled onChange={() => {}} />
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
          title={`Archiver «${NARROW_NBSP}Sorties${NARROW_NBSP}» et ses 2 lignes${NARROW_NBSP}?`}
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

      <Section title="FormError, leave guard">
        {saveFailed ? <FormError onRetry={() => setSaveFailed(false)} /> : null}
        <TextField label="Nom" defaultValue="Courses" readOnly />
        <Switch
          label="Modifications non enregistrées"
          checked={dirty}
          onChange={setDirty}
        />
        <Link
          href="/kit?autre"
          className="text-body-medium text-primary underline"
        >
          Voir les opérations
        </Link>
      </Section>

      <Section title="Arrival (pocket-arrive)">
        <Button variant="secondary" onClick={() => setArrival((n) => n + 1)}>
          Réessayer
        </Button>
        <ul key={arrival} className="flex flex-col">
          {["Loyer", "Courses", "Sorties", "Carburant", "Électricité"].map(
            (name, i) => (
              <li
                key={name}
                className="pocket-arrive flex min-h-list-one-line items-center border-b border-outline-variant px-4 text-body-large"
                style={{ "--i": i } as CSSProperties}
              >
                {name}
              </li>
            ),
          )}
        </ul>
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
        <EmptyState icon="savings" tone="mimosa" title="La poche est vide" />
        <EmptyState
          variant="lock"
          title="Rien ce mois-ci pour l’instant"
          action={<Button variant="tonal">Voir le plan de janvier</Button>}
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
