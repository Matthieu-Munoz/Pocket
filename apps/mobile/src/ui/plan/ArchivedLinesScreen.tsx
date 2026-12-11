// `/plan/archived`, _Lignes archivées_ from Plan's overflow (plan.md
// § Archive and delete; patterns § Archive versus delete): each archived
// line with its group's avatar, muted, meta _Archivée_ and _Désarchiver_;
// with none, the section empty state _Aucune ligne archivée._ Readable
// offline from the cache; _Désarchiver_ is a plan write, online only like
// Plan's (_Pas de connexion. Le plan se modifie en ligne._).
import type { Id } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api } from "@/data/api";
import { useLocalData } from "@/data/local";
import { refresh } from "@/data/sync";
import { textStyle } from "../fonts";
import { EmptyState } from "../pocket/EmptyState";
import { settle } from "../settle";
import { Button } from "../system/Button";
import { Screen, ScreenScrollView } from "../system/Screen";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import {
  type ArchivedLineItem,
  archivedLineItems,
  ARCHIVED_LINES_COPY as C,
  unarchiveLineSteps,
} from "./archived-lines";
import { PLAN_COPY } from "./copy";
import { GroupAvatar } from "./GroupAvatar";
import { useOnline, writeErrorMessage } from "./useOnline";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/plan");
}

/** The list, from its items (tests render it without data). */
export function ArchivedLinesList({
  items,
  busy,
  onUnarchive,
}: {
  items: readonly ArchivedLineItem[];
  busy: Id | null;
  onUnarchive: (item: ArchivedLineItem) => void;
}) {
  const { colors } = useTheme();
  if (items.length === 0)
    return <EmptyState variant="section" title={C.empty} />;
  return (
    <View>
      {items.map((item) => (
        <View key={item.line.id} style={styles.row}>
          <View accessible accessibilityLabel={item.spoken} style={styles.main}>
            {item.group ? <GroupAvatar group={item.group} size="row" /> : null}
            <View style={styles.text}>
              <Text
                style={[
                  textStyle("bodyLarge"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {item.line.name}
              </Text>
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {item.meta}
              </Text>
            </View>
          </View>
          <Button
            variant="text"
            label={C.unarchive}
            accessibilityLabel={item.unarchiveLabel}
            loading={busy === item.line.id}
            onPress={() => onUnarchive(item)}
          />
        </View>
      ))}
    </View>
  );
}

export function ArchivedLinesScreen() {
  const { data } = useLocalData();
  const online = useOnline();
  const snackbar = useSnackbar();
  const [busy, setBusy] = useState<Id | null>(null);
  const items = archivedLineItems(data?.lines ?? [], data?.groups ?? []);
  const unarchive = (item: ArchivedLineItem) => {
    if (!online) {
      snackbar.show({ message: PLAN_COPY.offlinePlan });
      return;
    }
    setBusy(item.line.id);
    settle(
      (async () => {
        try {
          for (const step of unarchiveLineSteps(item.group)) {
            if (step === "group" && item.group)
              await api.groupsUnarchive({ params: { id: item.group.id } });
            else await api.linesUnarchive({ params: { id: item.line.id } });
          }
        } finally {
          // A failure after the group came back still shows the group.
          await refresh().catch(() => {});
        }
      })(),
      {
        failed: (e) => snackbar.show({ message: writeErrorMessage(e) }),
        always: () => setBusy(null),
      },
    );
  };
  return (
    <Screen title={C.title} onBack={goBack}>
      <ScreenScrollView contentContainerStyle={styles.content}>
        <ArchivedLinesList items={items} busy={busy} onUnarchive={unarchive} />
      </ScreenScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: space[8] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: size.listTwoLine,
    paddingStart: space[4],
    paddingEnd: space[2],
    paddingVertical: space[2],
    gap: space[2],
  },
  main: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
