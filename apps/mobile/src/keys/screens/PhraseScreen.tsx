// _Tes 12 mots de récupération_ (recovery-phrase.md): one screen, the words
// visible at once, the warning, the kit, then _C’est noté_, which notes them
// (Home's reminder leaves, _Réglages_ reads _Notés_) and goes on: Home, or
// the backup that asked for them (`?after=backup`, phrase-return.ts). In the
// first run (`?first=1`) _Plus tard_ is beside it and Home's reminder waits.
// _Imprimer le kit de récupération_ sends the kit to Android's print dialog,
// which prints it or saves it as a PDF; that counts as noting them.
import { KEYS_COPY as C, type Id } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { saveBackupNow } from "@/safety/BackupParts";
import { stacksAt } from "@/ui/font-scale";
import { Button } from "@/ui/system/Button";
import { Reveal } from "@/ui/system/Reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { PAGE_GAP, Page, Para, WordGrid } from "../parts";
import { afterNoted, phraseAfter } from "../phrase-return";
import { currentKey, phraseVault, printRecoveryKit } from "../services";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function PhraseScreen() {
  const { first, after } = useLocalSearchParams<{
    first?: string;
    after?: string;
  }>();
  const snackbar = useSnackbar();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const [kept, setKept] = useState<{ pocketId: Id; words: string[] } | null>(
    null,
  );
  const [printing, setPrinting] = useState(false);
  const noting = useRef(false);

  useEffect(() => {
    let live = true;
    currentKey()
      .then(async (key) => {
        const phrase = key ? await phraseVault.read(key.pocketId) : null;
        if (live && key && phrase) {
          setKept({ pocketId: key.pocketId, words: phrase.words });
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  const print = () => {
    if (printing) return;
    setPrinting(true);
    printRecoveryKit()
      .catch(() => {})
      .finally(() => setPrinting(false));
  };

  const note = () => {
    if (!kept || noting.current) return;
    // Never released: both ways out leave this screen for good.
    noting.current = true;
    const goOn = (noted: boolean) =>
      afterNoted(phraseAfter(after), noted, {
        // Back to the Home under Réglages, not a second one over it.
        home: () => router.dismissTo("/"),
        back: (count) => router.dismiss(count),
        save: () => void saveBackupNow(snackbar),
      });
    // Not kept as noted: on all the same, Home's reminder asks again.
    phraseVault.markNoted(kept.pocketId).then(
      () => goOn(true),
      () => goOn(false),
    );
  };

  const noted = (
    <Button
      variant="primary"
      label={C.noted}
      onPress={note}
      disabled={!kept}
      fullWidth
    />
  );
  const later = (
    <Button
      variant="text"
      flush={stacked ? undefined : "start"}
      label={C.later}
      onPress={() => router.replace("/")}
      fullWidth={stacked}
    />
  );

  return (
    <Page
      title={first ? undefined : C.wordsRow}
      onBack={first ? undefined : goBack}
      heading={C.phraseTitle}
      focusHeading
      footer={
        !first ? (
          noted
        ) : stacked ? (
          <>
            {noted}
            {later}
          </>
        ) : (
          <View style={styles.beside}>
            {later}
            <View style={styles.grow}>{noted}</View>
          </View>
        )
      }
    >
      <Para>{C.phraseIntro}</Para>
      {/* Read once and never cleared here: they go with the screen, no copy
          of them ever leaves by itself. */}
      <Reveal open={kept !== null} gap={PAGE_GAP}>
        {kept ? <WordGrid words={kept.words} /> : null}
      </Reveal>
      <Para>{C.phraseWarning}</Para>
      <Para small>{C.phraseHint}</Para>
      <Reveal open={kept !== null} gap={PAGE_GAP}>
        <Button
          variant="secondary"
          label={C.printKit}
          icon="print"
          onPress={print}
          loading={printing}
          fullWidth
        />
      </Reveal>
    </Page>
  );
}

const styles = StyleSheet.create({
  beside: { flexDirection: "row", alignItems: "center", gap: space[2] },
  grow: { flex: 1 },
});
