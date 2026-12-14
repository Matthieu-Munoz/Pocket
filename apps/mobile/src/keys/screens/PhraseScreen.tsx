// _Tes 12 mots de récupération_ (recovery-phrase.md): hidden first
// (_Personne ne regarde ?_), then the grid, the warning, _Je les ai notés_.
// From the first run (`?first=1`) there is no _Plus tard_ on the way to Home
// but the banner stays until they are checked. _Imprimer le kit de
// récupération_ (secondary; its print icon waits for the symbol table, a
// kits request) sends the kit to Android's print
// dialog, which prints it or saves it as a PDF; that counts as noting them.
import { KEYS_COPY as C } from "@pocket/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Button } from "@/ui/system/Button";
import { Page, Para, WordGrid } from "../parts";
import { phraseAfter, verifyHref } from "../phrase-return";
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
  const [words, setWords] = useState<string[] | null>(null);
  const [shown, setShown] = useState(false);
  const [printing, setPrinting] = useState(false);
  const print = () => {
    if (printing) return;
    setPrinting(true);
    printRecoveryKit()
      .catch(() => {})
      .finally(() => setPrinting(false));
  };

  useEffect(() => {
    let live = true;
    currentKey()
      .then((key) => (key ? phraseVault.read(key.pocketId) : null))
      .then(
        (kept) => {
          if (live) setWords(kept?.words ?? null);
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, []);

  return (
    <Page
      title={first ? undefined : C.wordsRow}
      onBack={first ? undefined : goBack}
      heading={C.phraseTitle}
      footer={
        shown ? (
          <>
            <Button
              variant="primary"
              label={C.noted}
              onPress={() => router.push(verifyHref(phraseAfter(after)))}
              fullWidth
            />
            {first ? (
              <Button
                variant="text"
                label={C.later}
                onPress={() => router.replace("/")}
                fullWidth
              />
            ) : null}
          </>
        ) : (
          <Button
            variant="primary"
            label={C.showWords}
            onPress={() => setShown(true)}
            disabled={words === null}
            fullWidth
          />
        )
      }
    >
      <Para>{C.phraseIntro}</Para>
      {shown && words ? (
        <WordGrid words={words} />
      ) : (
        <Para>{C.hiddenTitle}</Para>
      )}
      <Para>{C.phraseWarning}</Para>
      <Para small>{C.phraseHint}</Para>
      {words ? (
        <Button
          variant="secondary"
          label={C.printKit}
          icon="print"
          onPress={print}
          loading={printing}
          fullWidth
        />
      ) : null}
    </Page>
  );
}
