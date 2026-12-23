import {
  type ComptesView,
  COMPTES_COPY as copy,
  type SlipView,
  stackSlips,
} from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { useEffect, useRef, useState } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { textStyle } from "../fonts";
import { Pocket } from "../objects/Pocket";
import { PocketAccountRows } from "../objects/PocketAccountRows";
import { SlipStack } from "../objects/SlipStack";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { InfoSheet } from "../system/InfoSheet";
import { RingPressable } from "../system/RingPressable";
import { RowMotion } from "../system/RowMotion";
import { useTheme } from "../theme";
import { AccountDayReader, type ReaderRef } from "./AccountDayReader";
import { usePendingTransfer } from "./account-sheet-save";
import type { ListPocketProps } from "./ComptesList";
import { openAccount } from "./routes";

type Slip = ComptesView["slips"]["all"][number];

export function ComptesPocket({
  view,
  onSheet,
  onCreateAccount,
  request,
  readerRef,
}: ListPocketProps & { readerRef: ReaderRef }) {
  const figure = useRef<HostInstance | null>(null);
  const [fromList, setFromList] = useState<((slip: SlipView) => void) | null>(
    null,
  );
  const pending = usePendingTransfer();
  const { lead, others, conclusion, total } = view.everyday;
  const { all } = view.slips;
  useEffect(() => {
    if (!all.length) setFromList(null);
  }, [all.length]);

  // On Comptes the words of a warning always lead to its account. Home's
  // stack enables the word button for slips that have a detail.
  const stack = stackSlips<SlipView>(
    all.map((s) =>
      s.key === "low" ? { ...s, more: { text: null, choices: [] } } : s,
    ),
  );
  const resolve = (shown: SlipView) =>
    all.find(
      (s) =>
        s.id === shown.id &&
        s.title === shown.title &&
        s.detail === shown.detail,
    );
  function open(shown: SlipView) {
    if (pending.isBusy()) return;
    const slip = resolve(shown);
    if (!slip) return;
    if (slip.key === "low") openAccount(slip.accountId);
    else return onSheet({ kind: "pending", id: slip.action.id });
  }
  function submit(shown: SlipView, choice: "done" | "ignore") {
    const slip = resolve(shown);
    if (!slip || pending.isBusy()) return false;
    if (slip.key === "low") {
      if (slip.action.kind === "transfer")
        onSheet({ kind: "transfer", draft: slip.action });
      else openAccount(slip.accountId);
      // The bank action is a proposal, never a successful pending transfer.
      return false;
    }
    return pending.submit(slip.action.id, choice, {
      title: shown.title,
      detail: shown.detail,
    });
  }
  const error = pending.error;
  const failed =
    error && all.find((s) => s.key === "transfer" && s.action.id === error.id);
  const waiting = (
    <SlipStack
      slips={stack}
      figure={figure}
      request={request}
      asks={(slip) => slip.key === "low"}
      failure={
        error && failed
          ? {
              id: failed.id,
              message: error.message,
              label: copy.retry,
              ignore: error.action === "ignore",
              retry: pending.retry,
            }
          : undefined
      }
      onAct={(slip) => submit(slip, "done")}
      onChoice={(slip, choice) =>
        choice.kind === "ignore" && submit(slip, "ignore")
      }
      onMore={open}
      onAll={(next) => setFromList(() => next)}
    />
  );
  const content = lead ? (
    <>
      <AccountDayReader
        lead={lead}
        line={view.line}
        readerRef={readerRef}
        figure={figure}
        onPress={() => openAccount(lead.id)}
      />
      {others.length > 0 && (
        <PocketAccountRows
          header={false}
          rows={others}
          note={null}
          onAccount={openAccount}
        />
      )}
    </>
  ) : (
    <View ref={figure} collapsable={false} style={styles.add}>
      <Button
        variant="text"
        tone="onBrand"
        label={copy.addAccount}
        icon="add"
        onPress={onCreateAccount}
      />
    </View>
  );
  return (
    <>
      <Pocket
        slips={waiting}
        pages={[{ key: "accounts", name: copy.title, content }]}
        foot={conclusion}
        footAmount={total?.text}
        footSpoken={total?.spoken}
      />
      {fromList && all.length > 0 && (
        <WaitingList
          all={all}
          onOpen={fromList}
          onClose={() => setFromList(null)}
        />
      )}
    </>
  );
}

function WaitingList({
  all,
  onOpen,
  onClose,
}: {
  all: Slip[];
  onOpen: (s: Slip) => void;
  onClose: () => void;
}) {
  const { colors, pocket } = useTheme();
  const leaving = useRef(false);
  return (
    <InfoSheet title={copy.todo} closeLabel={copy.close} onClose={onClose}>
      {(close) => (
        <RowMotion scope="waiting">
          {all.map((slip) => (
            <RingPressable
              key={slip.id}
              ring={{ radius: corner.medium, inside: true }}
              accessibilityRole="button"
              accessibilityLabel={`${slip.title}, ${slip.detail}`}
              onPress={() => {
                if (leaving.current) return;
                leaving.current = true;
                close(() => {
                  onClose();
                  onOpen(slip);
                });
              }}
              style={styles.row}
            >
              <View style={styles.words}>
                <Text
                  style={[
                    textStyle("titleMedium"),
                    { color: colors.onSurface },
                  ]}
                >
                  {slip.title}
                </Text>
                <Text
                  style={[textStyle("bodyMedium"), { color: pocket.pencil }]}
                >
                  {slip.detail}
                </Text>
              </View>
              <Icon
                name="chevron_right"
                size={size.iconDense}
                color={pocket.pencil}
              />
            </RingPressable>
          ))}
        </RowMotion>
      )}
    </InfoSheet>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space[3],
    gap: space[2],
    minHeight: size.listOneLine,
  },
  words: { flex: 1 },
  add: { alignItems: "center", paddingTop: space[5] },
});
