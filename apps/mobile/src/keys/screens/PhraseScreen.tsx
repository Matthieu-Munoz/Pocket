// _Tes 12 mots de récupération_ (recovery-phrase.md): one screen, the words
// visible at once, the warning, the kit, then _C’est noté_, which notes them
// (Home's reminder leaves, _Réglages_ reads _Notés_) and goes on: Home, or
// the backup that asked for them (`?after=backup`, phrase-return.ts). In the
// first run (`?first=1`) _Plus tard_ is beside it and Home's reminder waits.
// New words from _Changer mes mots_ (`?change=1`) replace the others at _C’est
// noté_, and so do a key change's: the page waits for the relay, and stays
// with the same words while they aren't surely in place, saying which ones
// open the budget. Leaving before changes nothing.
// _Imprimer le kit de récupération_ sends the kit to Android's print dialog,
// which prints it or saves it as a PDF; that counts as noting the words in
// use, never new ones that replace them.
// No screenshot and nothing in the recents while the page is there: the
// words are read once the window is secured, and it is let go with the page.
import { KEYS_COPY as C, type Id } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router, useLocalSearchParams } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { saveBackupNow } from "@/safety/BackupParts";
import { secureWindow } from "@/safety/secure-device";
import { stacksAt } from "@/ui/font-scale";
import { Button } from "@/ui/system/Button";
import { FadeTo } from "@/ui/system/FadeTo";
import { haptic } from "@/ui/system/haptics";
import { useSnackbar } from "@/ui/system/snackbar";
import {
  newWordsNote,
  WORDS_MAY_BE_OLD,
  WORDS_TO_NOTE,
  waitingNote,
} from "../error-note";
import { Note, Page, Para, WordGrid } from "../parts";
import { afterNoted, phraseAfter } from "../phrase-return";
import type { WordsPending } from "../rotation-words";
import {
  currentKey,
  noteKeyChange,
  notePhoneWordsChange,
  noteWords,
  printRecoveryKit,
  subscribeKeptWords,
  wordsShown,
} from "../services";
import { WordsChangedElsewhereError } from "../words-change";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** The grid's room while the words are read: 12 lines with nothing in them. */
const BLANK = Array.from({ length: 12 }, () => "\u00a0");

/**
 * Its room is kept from the first frame, so nothing under it moves; what it
 * holds fades in once `shown`, out of reach and out of TalkBack until then.
 * It has no way out: taken away, it is gone at once.
 */
function InItsRoom({
  shown,
  children,
}: {
  shown: boolean;
  children: ReactNode;
}) {
  return (
    <View
      pointerEvents={shown ? "auto" : "none"}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
    >
      <FadeTo opacity={shown ? 1 : 0}>{children}</FadeTo>
    </View>
  );
}

export function PhraseScreen() {
  const { first, after, change } = useLocalSearchParams<{
    first?: string;
    after?: string;
    change?: string;
  }>();
  const changing = change === "1";
  const snackbar = useSnackbar();
  const stacked = stacksAt(useWindowDimensions().fontScale);
  const [kept, setKept] = useState<{
    pocketId: Id;
    words: string[];
    /** They don't open the Pocket's envelope: shown, never noted nor printed. */
    doubted: boolean;
    /** A key change's: they open nothing until they are noted. */
    waiting: boolean;
    /** _Changer mes mots_' new ones: _C’est noté_ sends them. */
    change: boolean;
    /** New ones noted here aren't surely in place. */
    waits: WordsPending | null;
  } | null>(null);
  /** Read, and this phone keeps none: no room for them either. */
  const [none, setNone] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [sending, setSending] = useState(false);
  /** Why the new words didn't take the others' place: over the buttons. */
  const [said, setSaid] = useState<string | null>(null);
  const noting = useRef(false);
  const shown = useRef<string[] | null>(null);

  const read = useCallback(
    async (live: () => boolean) => {
      const key = await currentKey();
      const phrase = key ? await wordsShown(key.pocketId, changing) : null;
      if (!live()) return;
      const next = key &&
        phrase && {
          pocketId: key.pocketId,
          words: phrase.words,
          doubted: phrase.doubted === true,
          waiting: phrase.waiting === true,
          change: phrase.change === true,
          waits: phrase.waits ?? null,
        };
      setNone(!next && shown.current === null);
      setKept((now) => {
        // The words on screen never turn into others: these aren't the
        // Pocket's any more.
        if (now && next?.words.join(" ") !== now.words.join(" "))
          return { ...now, doubted: true, waiting: false, waits: null };
        return next || null;
      });
      if (next) shown.current = next.words;
      if (!next?.waits) setSaid(null);
    },
    [changing],
  );

  useEffect(() => {
    let live = true;
    const secured = secureWindow.hold();
    secured.ready
      .then(() => read(() => live))
      .catch(() => {
        if (live) setNone(true);
      });
    // What the words are changed elsewhere (a try of the launch's, another
    // device's change): read again, not under the page's own.
    const told = subscribeKeptWords(() => {
      if (!noting.current) read(() => live).catch(() => {});
    });
    return () => {
      live = false;
      told();
      secured.release();
    };
  }, [read]);

  const print = () => {
    if (printing) return;
    setPrinting(true);
    printRecoveryKit(changing)
      .catch(() => {})
      .finally(() => setPrinting(false));
  };

  const note = () => {
    if (!kept || noting.current) return;
    // Released only when a change couldn't be done: the other ways out leave
    // this screen for good.
    noting.current = true;
    const goOn = (noted: boolean) =>
      afterNoted(phraseAfter(after), noted, {
        // Back to the Home under Réglages, not a second one over it.
        home: () => router.dismissTo("/"),
        back: (count) => router.dismiss(count),
        save: () => void saveBackupNow(snackbar),
      });
    if (kept.change) {
      setSending(true);
      setSaid(null);
      notePhoneWordsChange(kept.words).then(
        () => goOn(true),
        (error: unknown) => {
          setSending(false);
          haptic("reject");
          // These words are nobody's any more.
          if (error instanceof WordsChangedElsewhereError) {
            snackbar.show({ message: error.message });
            goBack();
            return;
          }
          noting.current = false;
          read(() => true)
            .catch(() => {})
            .then(() => setSaid(newWordsNote(error)));
        },
      );
      return;
    }
    if (kept.waiting) {
      setSending(true);
      setSaid(null);
      noteKeyChange(kept.words)
        .catch((error: unknown) => ({
          landed: false,
          note: newWordsNote(error),
        }))
        .then(async ({ landed, note }) => {
          if (landed) return goOn(true);
          haptic("reject");
          noting.current = false;
          await read(() => true).catch(() => {});
          setSending(false);
          setSaid(note);
        });
      return;
    }
    // Not kept as noted: on all the same, Home's reminder asks again.
    noteWords(kept.pocketId).then(
      () => goOn(true),
      () => goOn(false),
    );
  };

  // What the last try said, or what waits since an earlier one.
  const which = sending
    ? null
    : (said ?? (kept?.waits ? waitingNote(kept.waits) : null));

  const noted = (
    <Button
      variant="primary"
      label={C.noted}
      onPress={note}
      disabled={!kept}
      loading={sending}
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
        kept?.doubted ? (
          which ? (
            <Note text={which} />
          ) : null
        ) : !first ? (
          <>
            <Note text={which} />
            {noted}
          </>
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
      <Para>
        {kept?.doubted
          ? WORDS_MAY_BE_OLD
          : kept?.waiting
            ? WORDS_TO_NOTE
            : C.phraseIntro}
      </Para>
      {none ? null : (
        <InItsRoom shown={kept !== null}>
          <WordGrid words={kept?.words ?? BLANK} />
        </InItsRoom>
      )}
      <Para>{C.phraseWarning}</Para>
      <Para small>{C.phraseHint}</Para>
      {none || kept?.doubted ? null : (
        <InItsRoom shown={kept !== null}>
          <Button
            variant="secondary"
            label={C.printKit}
            icon="print"
            onPress={print}
            loading={printing}
            fullWidth
          />
        </InItsRoom>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  beside: { flexDirection: "row", alignItems: "center", gap: space[2] },
  grow: { flex: 1 },
});
