// Step 1, _Début du mois_ (setup.md § Step 1): _Le 1er du mois_, _Le 5_
// (default, one tap) or _Un autre jour_ with a small day picker in its row,
// and the live preview of the current budget month (a polite live region).
import { corner, lock, size, space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../../fonts";
import { objectTextStyle } from "../../objects/object-type";
import { localApi as api } from "../../plan/pocket-store";
import { Chevron } from "../../system/Chevron";
import { CrossFade } from "../../system/CrossFade";
import { RadioGroup } from "../../system/RadioGroup";
import { Reveal } from "../../system/Reveal";
import { RingPressable } from "../../system/RingPressable";
import { SelectMenu } from "../../system/SelectMenu";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { startDayPreview } from "../steps";

type Choice = "1" | "5" | "other";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: String(i + 1),
}));

export function StartDayStep() {
  const { pocket } = useTheme();
  const { data, today } = useSetup();
  const { busy: saving, advance, errorBox } = useSetupNav();
  const stored =
    data.rules.length > 0
      ? (data.rules[data.rules.length - 1]?.startDay ?? 5)
      : 5;
  const [choice, setChoice] = useState<Choice>(
    stored === 1 ? "1" : stored === 5 ? "5" : "other",
  );
  const [other, setOther] = useState(
    stored === 1 || stored === 5 ? 27 : stored,
  );
  const day = choice === "other" ? other : Number(choice);
  const preview = startDayPreview(today, day);

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={saving}
          onContinue={() =>
            void advance(() =>
              api.settingsStartDay({ body: { startDay: day } }),
            )
          }
        />
      }
    >
      <RadioGroup<Choice>
        variant="rows"
        legendHidden
        legend={C.startDay}
        value={choice}
        onChange={(next) => {
          if (!saving) setChoice(next);
        }}
        options={[
          { value: "1", label: C.firstOfMonth },
          { value: "5", label: C.fifth },
          {
            value: "other",
            label: C.otherDay,
            end: <DaySelect day={other} disabled={saving} onDay={setOther} />,
          },
        ]}
      />
      <View accessibilityLiveRegion="polite" style={styles.preview}>
        <CrossFade value={preview.sentence} quiet>
          <Text style={[styles.sentence, { color: pocket.pencil }]}>
            {preview.sentence}
          </Text>
        </CrossFade>
        <Reveal open={Boolean(preview.february)} gap={styles.preview.gap}>
          <Text style={[styles.sentence, { color: pocket.pencil }]}>
            {preview.february}
          </Text>
        </Reveal>
      </View>
    </StepLayout>
  );
}

/** The day, in its row: small, its list the app's own menu. */
function DaySelect({
  day,
  disabled,
  onDay,
}: {
  day: number;
  disabled: boolean;
  onDay: (day: number) => void;
}) {
  const { colors, pocket } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <RingPressable
      ring={{ radius: corner.medium }}
      disabled={disabled}
      accessibilityRole="combobox"
      accessibilityLabel={C.otherDay}
      accessibilityValue={{ text: String(day) }}
      accessibilityState={{ disabled, expanded: open }}
      onPress={() => setOpen(true)}
      style={[
        styles.select,
        { borderColor: colors.outlineVariant, backgroundColor: pocket.object },
      ]}
    >
      <Text style={[textStyle("bodyLarge"), { color: colors.onSurface }]}>
        {day}
      </Text>
      <Chevron open={open} color={colors.onSurfaceVariant} />
      <SelectMenu
        open={open}
        value={String(day)}
        options={DAY_OPTIONS}
        onChange={(v) => onDay(Number(v))}
        onClose={() => setOpen(false)}
      />
    </RingPressable>
  );
}

const styles = StyleSheet.create({
  // On the title's edge, the lock's 14 under the rows.
  preview: {
    gap: space[1],
    marginHorizontal: space[1],
    marginTop: -space.half,
  },
  sentence: {
    ...objectTextStyle("labelLoose"),
    lineHeight: lock.lineHeight.figureUnder,
  },
  select: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[1],
    minHeight: size.touchTarget,
    paddingLeft: space[3],
    paddingRight: space[2],
    borderWidth: size.fieldBorder,
    borderRadius: corner.medium,
  },
});
