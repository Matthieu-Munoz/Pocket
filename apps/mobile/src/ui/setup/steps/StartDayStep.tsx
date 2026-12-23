// Step 1, _Début du mois_ (setup.md § Step 1): _Le 1er du mois_, _Le 5_
// (default, one tap) or _Un autre jour_ with a day picker, and the live
// preview of the current budget month (a polite live region).
import { space } from "@pocket/tokens";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { textStyle } from "../../fonts";
import { localApi as api } from "../../plan/pocket-store";
import { CrossFade } from "../../system/CrossFade";
import { RadioGroup } from "../../system/RadioGroup";
import { Reveal } from "../../system/Reveal";
import { SelectField } from "../../system/SelectField";
import { useTheme } from "../../theme";
import { SETUP_COPY as C } from "../copy";
import { StepButtons, StepLayout, useSetup, useSetupNav } from "../frame";
import { startDayPreview } from "../steps";

type Choice = "1" | "5" | "other";

const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: i === 0 ? C.firstOfMonth : `Le ${i + 1}`,
}));

export function StartDayStep() {
  const { colors } = useTheme();
  const { data, today } = useSetup();
  const { busy, advance, errorBox } = useSetupNav();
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
  const saving = busy !== null;

  return (
    <StepLayout
      errorBox={errorBox}
      bottom={
        <StepButtons
          busy={busy}
          onContinue={() =>
            void advance("continue", () =>
              api.settingsStartDay({ body: { startDay: day } }),
            )
          }
        />
      }
    >
      <RadioGroup<Choice>
        legend={C.startDay}
        value={choice}
        onChange={(next) => {
          if (!saving) setChoice(next);
        }}
        options={[
          { value: "1", label: C.firstOfMonth },
          { value: "5", label: C.fifth },
          { value: "other", label: C.otherDay },
        ]}
      />
      <Reveal open={choice === "other"} gap={space[4]}>
        <SelectField
          label={C.otherDay}
          value={String(other)}
          options={DAY_OPTIONS}
          disabled={saving}
          onChange={(v) => setOther(Number(v))}
        />
      </Reveal>
      <View accessibilityLiveRegion="polite" style={styles.preview}>
        <CrossFade value={preview.sentence} quiet>
          <Text style={[textStyle("bodyMedium"), { color: colors.onSurface }]}>
            {preview.sentence}
          </Text>
        </CrossFade>
        <Reveal open={Boolean(preview.february)} gap={styles.preview.gap}>
          <Text
            style={[
              textStyle("bodyMedium"),
              { color: colors.onSurfaceVariant },
            ]}
          >
            {preview.february}
          </Text>
        </Reveal>
      </View>
    </StepLayout>
  );
}

const styles = StyleSheet.create({
  preview: { gap: space[1], marginTop: space[2] },
});
