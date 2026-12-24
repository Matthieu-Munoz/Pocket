// Dev-only gallery of the Android kit in its states (rebrand plan, Task M5):
// every Pocket control at rest, focused, in error, in error and focused, and
// disabled, plus the hero preview in the example world (Thursday 10 December
// 2026, Reste à dépenser 785,65 €). Open it with `pocket:///kit` once the app
// has started. Every
// string comes from docs/design/09-content.md; section headings name the
// components (a developer page, never shipped).
import {
  type Cents,
  EXPENSE_TIMINGS,
  type ExpenseTiming,
  type IsoDate,
  LINE_GENRES,
  type LineGenre,
  NBSP,
  TIMING_LEGEND,
} from "@pocket/shared";
import { corner, size, space, type } from "@pocket/tokens";
import { Redirect } from "expo-router";
import { type ReactNode, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KEY_FAMILY, textStyle } from "@/ui/fonts";
import { EmptyState } from "@/ui/pocket/EmptyState";
import { GroupAvatar } from "@/ui/pocket/GroupAvatar";
import { AddButton } from "@/ui/system/AddButton";
import { AmountField } from "@/ui/system/AmountField";
import { Button } from "@/ui/system/Button";
import { Checkbox } from "@/ui/system/Checkbox";
import { Chip } from "@/ui/system/Chip";
import { DateField } from "@/ui/system/DateField";
import { EntryAmountField } from "@/ui/system/EntryAmountField";
import { FieldFrame } from "@/ui/system/FieldFrame";
import { FieldRow } from "@/ui/system/FieldRow";
import { Icon } from "@/ui/system/Icon";
import { IconButton } from "@/ui/system/IconButton";
import { InlineTextField } from "@/ui/system/InlineTextField";
import { NotesField } from "@/ui/system/NotesField";
import { PocketShape } from "@/ui/system/PocketShape";
import { PressBase } from "@/ui/system/PressBase";
import { RadioGroup } from "@/ui/system/RadioGroup";
import { Screen, ScreenScrollView } from "@/ui/system/Screen";
import { SearchField } from "@/ui/system/SearchField";
import { SegmentedButtons } from "@/ui/system/SegmentedButtons";
import { SelectField } from "@/ui/system/SelectField";
import { Switch } from "@/ui/system/Switch";
import { TextField } from "@/ui/system/TextField";
import { useTheme } from "@/ui/theme";

const GENRE_ICONS = {
  income: "south_west",
  expense: "receipt",
  savings: "savings",
} as const;

// The Pocket objects and their example views stay out of a release bundle
// (dev/pages.ts).
const KitObjects = __DEV__
  ? (
      require("@/ui/objects/KitObjects") as typeof import("@/ui/objects/KitObjects")
    ).KitObjects
  : null;

export default function Kit() {
  // Dev builds only.
  if (!__DEV__) return <Redirect href="/" />;
  return (
    // A top-level bar, to show the medium flexible bar collapsing on scroll.
    <Screen title="Kit">
      <ScreenScrollView contentContainerStyle={styles.page}>
        {KitObjects ? <KitObjects /> : null}
        <Gallery />
      </ScreenScrollView>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <Text
        style={[textStyle("titleMedium"), { color: colors.onSurfaceVariant }]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

/** A field's frame frozen in a state the screenshot can't hold (focus). */
function Frozen({
  label,
  text,
  focused,
  errorText,
}: {
  label: string;
  text: string;
  focused: boolean;
  errorText?: string;
}) {
  return (
    <FieldFrame
      label={label}
      focused={focused}
      error={Boolean(errorText)}
      disabled={false}
      errorText={errorText}
    >
      {(c) => (
        <Text style={[textStyle("bodyLarge"), { color: c.text }]}>{text}</Text>
      )}
    </FieldFrame>
  );
}

function Gallery() {
  const theme = useTheme();
  const [name, setName] = useState("Courses");
  const [amount, setAmount] = useState<Cents | null>(15500);
  const [balance, setBalance] = useState<Cents | null>(123456);
  const [frequency, setFrequency] = useState<"monthly" | "weekly" | "yearly">(
    "monthly",
  );
  const [date, setDate] = useState("2026-12-10" as IsoDate);
  const [search, setSearch] = useState("");
  const [notes, setNotes] = useState("");
  const [entry, setEntry] = useState("2400");
  const [rowName, setRowName] = useState("");
  const [rowNote, setRowNote] = useState("");
  const [day, setDay] = useState<"today" | "yesterday" | "other">("today");
  const [mode, setMode] = useState<"expense" | "income" | "transfer">(
    "expense",
  );
  const [genre, setGenre] = useState<LineGenre>("expense");
  const [timing, setTiming] = useState<ExpenseTiming>("flowing");
  const [automatic, setAutomatic] = useState(true);
  const [subscription, setSubscription] = useState(false);
  const [housing, setHousing] = useState(true);
  const [outings, setOutings] = useState(false);
  const [lineChip, setLineChip] = useState(true);
  const noop = () => {};

  return (
    <>
      <Section title="Button">
        <Button variant="primary" label="Enregistrer" onPress={noop} />
        <Button variant="secondary" label="Exporter en CSV" onPress={noop} />
        <Button variant="tonal" icon="add" label="Ajouter" onPress={noop} />
        <Button
          variant="tonal"
          icon="add"
          label="Ajouter"
          menu={{ expanded: false }}
          onPress={noop}
        />
        <Button variant="text" label="Annuler" onPress={noop} />
        <Button variant="primary" label="Enregistrer" loading onPress={noop} />
        <Button
          variant="tonal"
          icon="add"
          label="Ajouter"
          loading
          onPress={noop}
        />
        <View style={styles.row}>
          <Button variant="primary" label="Continuer" disabled onPress={noop} />
          <Button
            variant="secondary"
            label="Continuer"
            disabled
            onPress={noop}
          />
        </View>
        <Button variant="primary" label="Commencer" fullWidth onPress={noop} />
      </Section>

      <Section title="AddButton, IconButton">
        <View style={styles.row}>
          <AddButton label="Ajouter une dépense" onPress={noop} />
          <IconButton icon="arrow_back" label="Retour" onPress={noop} />
          <IconButton icon="close" label="Fermer" onPress={noop} />
          <IconButton icon="search" label="Rechercher" onPress={noop} />
          <IconButton
            icon="chevron_right"
            label="Mois suivant"
            disabled
            onPress={noop}
          />
        </View>
      </Section>

      <Section title="PressBase (key, keySave)">
        <View style={styles.row}>
          {["7", "8", "9"].map((digit) => (
            <PressBase
              key={digit}
              variant="key"
              radius={corner.large}
              onPress={noop}
              accessibilityLabel={digit}
              style={styles.key}
              objectStyle={[
                styles.keyFace,
                { backgroundColor: theme.pocket.field },
              ]}
            >
              <Text
                style={[styles.keyDigit, { color: theme.colors.onSurface }]}
              >
                {digit}
              </Text>
            </PressBase>
          ))}
          <PressBase
            variant="keySave"
            radius={corner.large}
            onPress={noop}
            accessibilityLabel="Enregistrer"
            style={styles.key}
            objectStyle={[
              styles.keyFace,
              { backgroundColor: theme.colors.primary },
            ]}
          >
            <Icon name="check" color={theme.colors.onPrimary} />
          </PressBase>
        </View>
      </Section>

      <Section title="PocketShape">
        <View style={styles.row}>
          {(["brand", "object", "menthe", "pivoine", "lagon"] as const).map(
            (tone) => (
              <PocketShape key={tone} tone={tone} style={styles.pot} />
            ),
          )}
        </View>
      </Section>

      <Section title="TextField">
        <TextField label="Nom" value={name} onChangeText={setName} />
        <Frozen label="Nom" text="Courses" focused />
        <TextField
          label="Nom"
          value=""
          errorText="Donne un nom à cette ligne"
        />
        <Frozen
          label="Nom"
          text=""
          focused
          errorText="Donne un nom à cette ligne"
        />
        <TextField
          label="Description"
          optional
          placeholder="Ajouter une description"
        />
        <TextField label="Solde dans Pocket" defaultValue="1 234,56" disabled />
      </Section>

      <Section title="AmountField">
        <AmountField
          label="Montant"
          main
          value={amount}
          onChange={(cents) => setAmount(cents)}
        />
        <AmountField
          label="Solde aujourd’hui"
          value={balance}
          onChange={(cents) => setBalance(cents)}
          allowNegative
          allowZero
        />
        <AmountField
          label="Montant prévu"
          value={0}
          onChange={noop}
          errorText="Le montant doit être supérieur à 0"
        />
      </Section>

      <Section title="EntryAmountField, InlineTextField, FieldRow">
        <EntryAmountField
          label="Montant"
          text={entry}
          onChangeText={setEntry}
          onRefused={noop}
        />
        <View>
          <FieldRow label="Nom">
            <InlineTextField
              label="Nom"
              placeholder="Facultatif"
              value={rowName}
              onChangeText={setRowName}
            />
          </FieldRow>
          <FieldRow label="Ligne" value="Courses" onPress={noop} />
          <FieldRow label="Note">
            <InlineTextField
              label="Note"
              multiline
              value={rowNote}
              onChangeText={setRowNote}
            />
          </FieldRow>
        </View>
      </Section>

      <Section title="SelectField, DateField">
        <SelectField
          label="Fréquence"
          value={frequency}
          onChange={setFrequency}
          options={[
            { value: "monthly", label: "Tous les mois" },
            { value: "weekly", label: "Chaque semaine" },
            { value: "yearly", label: "Tous les ans" },
          ]}
        />
        <DateField
          label="Date"
          value={date}
          max={"2026-12-10" as IsoDate}
          onChange={setDate}
        />
        <DateField
          label="Date"
          value={"2026-12-11" as IsoDate}
          onChange={noop}
          errorText="La date ne peut pas être dans le futur"
        />
      </Section>

      <Section title="SearchField, NotesField">
        <SearchField
          label="Rechercher une opération"
          value={search}
          onChange={setSearch}
          onClear={() => setSearch("")}
        />
        <SearchField
          label="Rechercher une opération"
          value="vétérinaire"
          onChange={noop}
          onClear={noop}
        />
        <NotesField
          label="Description"
          optional
          value={notes}
          onChange={setNotes}
          placeholder="Ajouter une description"
        />
      </Section>

      <Section title="Chip">
        <View style={styles.wrap}>
          <Chip
            label="Aujourd’hui"
            selected={day === "today"}
            onPress={() => setDay("today")}
          />
          <Chip
            label="Hier"
            selected={day === "yesterday"}
            onPress={() => setDay("yesterday")}
          />
          <Chip
            label="Autre date…"
            selected={day === "other"}
            onPress={() => setDay("other")}
          />
        </View>
        <View style={styles.wrap}>
          <Chip
            label="Période"
            leading={
              <Icon
                name="calendar_today"
                size={size.iconInline}
                color={theme.colors.onSurfaceVariant}
              />
            }
            onPress={noop}
          />
          <Chip label={`Ligne${NBSP}: Courses`} selected onPress={noop} />
          <Chip
            label="Courses"
            selected={lineChip}
            onPress={() => setLineChip((on) => !on)}
            avatar={(selected) => (
              <GroupAvatar
                group={{
                  icon: selected ? "check" : "shopping_cart",
                  color: "menthe",
                }}
                size="chip"
              />
            )}
          />
          <Chip label="courses bio" onRemove={noop} />
          <Chip label="Compte" disabled onPress={noop} />
        </View>
      </Section>

      <Section title="SegmentedButtons">
        <SegmentedButtons
          label="Type"
          value={mode}
          onChange={setMode}
          options={[
            { value: "expense", label: "Dépense" },
            { value: "income", label: "Revenu" },
            { value: "transfer", label: "Virement" },
          ]}
        />
        <SegmentedButtons
          label="Type"
          value="expense"
          disabled
          onChange={noop}
          options={[
            { value: "expense", label: "Dépense" },
            { value: "income", label: "Revenu" },
          ]}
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
            disabled: g.value === "savings",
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
        <Switch label="Rappel du soir" checked disabled onChange={noop} />
        <Checkbox
          label="Logement"
          checked={housing}
          onChange={setHousing}
          trailing={<IconButton icon="edit" label="Modifier" onPress={noop} />}
        />
        <Checkbox label="Sorties" checked={outings} onChange={setOutings} />
        <Checkbox label="Sorties" checked disabled onChange={noop} />
        <Checkbox label="Sorties" checked={false} error onChange={noop} />
      </Section>

      <Section title="EmptyState">
        <EmptyState
          icon="savings"
          title="Pas encore de poche"
          body="Une poche met de l’argent de côté pour un projet."
          action={
            <Button variant="tonal" label="Créer une poche" onPress={noop} />
          }
        />
        <EmptyState
          variant="section"
          title="Aucune ligne dans ce groupe"
          action={
            <Button variant="text" label="Ajouter une ligne" onPress={noop} />
          }
        />
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: space[4], paddingBottom: space[16], gap: space[8] },
  section: { gap: space[3] },
  row: { flexDirection: "row", alignItems: "center", gap: space[3] },
  // Chips are 48dp targets around a 32dp chip: rows need no gap of their own.
  wrap: { flexDirection: "row", flexWrap: "wrap", columnGap: space[2] },
  key: { width: size.keypadKeyHeight },
  keyFace: {
    height: size.keypadKeyMinHeight,
    alignItems: "center",
    justifyContent: "center",
  },
  keyDigit: {
    fontFamily: KEY_FAMILY,
    fontSize: type.amount.key.fontSize,
    lineHeight: type.amount.key.lineHeight,
  },
  pot: { width: size.fab, height: size.fab },
});
