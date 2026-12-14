// _Vérifions trois mots_ (recovery-phrase.md § Verify): three of the 12,
// typed back; a wrong one is named with its field.
import {
  KEYS_COPY as C,
  checkVerifyWords,
  notThatWord,
  verifyPositions,
  wordLabel,
} from "@pocket/shared";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/ui/system/Button";
import { useSnackbar } from "@/ui/system/snackbar";
import { TextField } from "@/ui/system/TextField";
import { Page, Para } from "../parts";
import { currentKey, phraseVault } from "../services";

const randomInt = (max: number) => Math.floor(Math.random() * max);

export function VerifyScreen() {
  const snackbar = useSnackbar();
  const positions = useMemo(() => verifyPositions(randomInt), []);
  const [kept, setKept] = useState<{
    pocketId: string;
    words: string[];
  } | null>(null);
  const [typed, setTyped] = useState(["", "", ""]);
  const [errors, setErrors] = useState<(string | null)[]>([null, null, null]);

  useEffect(() => {
    currentKey()
      .then(async (key) => {
        if (!key) return;
        const phrase = await phraseVault.read(key.pocketId);
        if (phrase) setKept({ pocketId: key.pocketId, words: phrase.words });
      })
      .catch(() => {});
  }, []);

  const verify = () => {
    if (!kept) return;
    const marks = checkVerifyWords(kept.words, positions, typed);
    setErrors(
      marks.map((m, i) =>
        m === "ok" ? null : notThatWord((positions[i] as number) + 1),
      ),
    );
    if (marks.every((m) => m === "ok")) {
      phraseVault
        .markNoted(kept.pocketId as never)
        .then(() => {
          snackbar.show({ message: C.verified });
          router.replace("/");
        })
        .catch(() => {});
    }
  };

  return (
    <Page
      title={C.verifyTitle}
      onBack={() => router.back()}
      footer={
        <Button
          variant="primary"
          label={C.verify}
          onPress={verify}
          disabled={!kept}
          fullWidth
        />
      }
    >
      <Para>{C.verifyHint}</Para>
      {positions.map((p, i) => (
        <TextField
          key={p}
          label={wordLabel(p + 1)}
          value={typed[i]}
          onChangeText={(text) =>
            setTyped((t) => t.map((v, j) => (j === i ? text : v)))
          }
          errorText={errors[i]}
          returnKeyType={i === 2 ? "done" : "next"}
          inputProps={{ autoCapitalize: "none", autoCorrect: false }}
        />
      ))}
      <Button
        variant="text"
        label={C.reviewWords}
        onPress={() => router.back()}
      />
    </Page>
  );
}
