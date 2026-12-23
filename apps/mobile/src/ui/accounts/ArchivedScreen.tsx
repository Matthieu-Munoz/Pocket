import { ACCOUNTS_COPY, accountRowView, type Id } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet } from "react-native";
import { deviceToday } from "@/data/today";
import { localApi as api, usePocketData } from "../plan/pocket-store";
import { writeErrorMessage } from "../plan/useOnline";
import { EmptyState } from "../pocket/EmptyState";
import { settle } from "../settle";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { haptic } from "../system/haptics";
import { RowMotion } from "../system/RowMotion";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { ArchivedPotRow } from "./ArchivedPots";
import {
  type ArchivedAccountEntry,
  archivedAccountEntries,
  archivedPotView,
  unarchivePotSteps,
} from "./archived-model";
import { ACCOUNT_ICONS, potAvatar } from "./comptes-model";
import { AccountRowItem } from "./parts";

export function backToAccounts() {
  if (router.canGoBack()) router.back();
  else router.replace("/accounts");
}

/**
 * `/accounts/archived`: archived accounts, muted, each with _Désarchiver_,
 * and archived pots nested under their account (an active account holding
 * one shows as its plain row, without action). A pot of an archived account
 * brings the account back first.
 */
export function ArchivedScreen() {
  const { data } = usePocketData(deviceToday());
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState<Id | null>(null);
  const entries = archivedAccountEntries(
    data?.accounts ?? [],
    data?.pots ?? [],
  );
  const groups = useMemo(
    () => new Map((data?.groups ?? []).map((g) => [g.id, g])),
    [data?.groups],
  );
  // What goes while _Désarchiver_ works was restored here.
  const own = busy !== null || undefined;
  const run = (id: Id, writes: () => Promise<void>) => {
    setBusy(id);
    settle(writes(), {
      done: () => haptic("confirm"),
      failed: (e) => {
        haptic("reject");
        snackbar.show({ message: writeErrorMessage(e) });
      },
      always: () => setBusy(null),
    });
  };
  const unarchive = (id: Id) =>
    run(id, async () => {
      await api.accountsUnarchive({ params: { id } });
    });
  const unarchivePot = (entry: ArchivedAccountEntry, potId: Id) =>
    run(potId, async () => {
      for (const step of unarchivePotSteps(entry.account)) {
        if (step === "account")
          await api.accountsUnarchive({ params: { id: entry.account.id } });
        else await api.potsUnarchive({ params: { id: potId } });
      }
    });
  return (
    <Screen title={ACCOUNTS_COPY.sections.archived} onBack={backToAccounts}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        <Arrival ready={data !== null}>
          <RowMotion scope={data ? "archived" : "loading"} own={own}>
            {data && !entries.length ? (
              // The last one unarchived: say so, not a blank page (AM9).
              <Arrive key="empty" index={0}>
                <EmptyState
                  variant="section"
                  title={ACCOUNTS_COPY.noneArchived}
                />
              </Arrive>
            ) : null}
            {entries.map((entry, i) => {
              const a = entry.account;
              return (
                <Arrive key={a.id} index={i}>
                  <AccountRowItem
                    muted={entry.archived}
                    item={{
                      icon: ACCOUNT_ICONS[a.kind],
                      view: accountRowView(a, {
                        isDefault: false,
                        potCount: 0,
                      }),
                    }}
                    action={
                      entry.archived ? (
                        <Button
                          variant="text"
                          label={ACCOUNTS_COPY.unarchive}
                          accessibilityLabel={`${ACCOUNTS_COPY.unarchive} ${a.name}`}
                          loading={busy === a.id}
                          onPress={() => unarchive(a.id)}
                        />
                      ) : undefined
                    }
                  />
                  <RowMotion scope={a.id} own={own}>
                    {entry.pots.map((pot) => (
                      <ArchivedPotRow
                        key={pot.id}
                        pot={pot}
                        look={potAvatar(pot, data?.lines ?? [], groups)}
                        action={
                          <Button
                            variant="text"
                            label={ACCOUNTS_COPY.unarchive}
                            accessibilityLabel={
                              archivedPotView(pot).unarchiveLabel
                            }
                            loading={busy === pot.id}
                            onPress={() => unarchivePot(entry, pot.id)}
                          />
                        }
                      />
                    ))}
                  </RowMotion>
                </Arrive>
              );
            })}
          </RowMotion>
        </Arrival>
      </ScreenScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space[8] },
});
