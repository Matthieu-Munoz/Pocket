// Réglages › _Compte Google_ (settings.md § Compte Google; design §8.5): the
// signed-in account (picture, name, address), then _Se déconnecter_,
// _Se déconnecter partout_ and _Supprimer mon compte_, each with its dialog.
// Signing out depends on the mode: with sync on, unsent changes are pushed
// first, and those left are counted with the plain export offered and
// `SUPPRIMER` to type; on the data home with sync off this phone is the only
// copy, so the backup comes first and `SUPPRIMER` is typed.

import { ApiError, ERROR_MESSAGES } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  auth,
  localDataPort,
  planForget,
  planSignOut,
  SignOutNeedsConfirmation,
  type SignOutPlan,
  useSession,
} from "@/data/auth";
import { CleanupAfterWipeError } from "@/data/local-store/cleanup-error";
import { textStyle } from "../fonts";
import { useOnline } from "../plan/useOnline";
import { SettingsRow, SettingsSection } from "../settings/SettingsBlock";
import { Arrive } from "../system/Arrive";
import { haptic } from "../system/haptics";
import { Icon } from "../system/Icon";
import { useSnackbar } from "../system/snackbar";
import { useTheme } from "../theme";
import {
  DeleteAccountDialog,
  KeepDataDialog,
  SignOutDialog,
} from "./AccountDialogs";
import {
  accountRows,
  fileActionNote,
  forgetDialog,
  removalNote,
  signOutDialog,
} from "./account-model";
import { ACCOUNT_COPY as C } from "./copy";
import { useLivePlan } from "./live-plan";

type Stage =
  | { step: "signOut"; plan: SignOutPlan; everywhere: boolean }
  | { step: "delete" }
  | { step: "keepData"; failed: boolean }
  | { step: "forget"; plan: SignOutPlan }
  | null;

function toSignIn() {
  router.replace("/sign-in");
}

/**
 * What the section asks, and what it is busy with. Réglages holds it: the
 * sections leave while the store changes key, which a sign-out may finish
 * first, and the question is still there when they are back.
 */
export function useAccountQuestion() {
  const [stage, setStage] = useState<Stage>(null);
  const [busy, setBusy] = useState<"signOut" | "everywhere" | null>(null);
  return { stage, setStage, busy, setBusy };
}

export function AccountSection({
  question,
}: {
  question: ReturnType<typeof useAccountQuestion>;
}) {
  const { colors } = useTheme();
  const state = useSession();
  const online = useOnline();
  const snackbar = useSnackbar();
  const { stage, setStage, busy, setBusy } = question;
  // Signed out everywhere or deleted elsewhere: say so before an action fails.
  useEffect(() => {
    void auth.check();
  }, []);
  const asked = stage?.step === "signOut" || stage?.step === "forget";
  useLivePlan(
    asked ? stage.plan : null,
    () =>
      stage?.step === "forget"
        ? planForget(localDataPort())
        : planSignOut(localDataPort(), { canPush: false }),
    (plan) =>
      setStage((s) =>
        s?.step === "signOut" || s?.step === "forget" ? { ...s, plan } : s,
      ),
  );
  if (state.status !== "signedIn" && state.status !== "expired") return null;
  const { user } = state;
  const rows = accountRows(state, { online });
  const failed = (error: unknown) => {
    haptic("reject");
    snackbar.show({
      message:
        error instanceof ApiError ? error.message : ERROR_MESSAGES.server,
    });
  };

  const startSignOut = async (everywhere: boolean) => {
    if (busy) return;
    setBusy(everywhere ? "everywhere" : "signOut");
    try {
      const plan = await planSignOut(localDataPort(), {
        canPush: state.status === "signedIn" && online,
      });
      setStage({ step: "signOut", plan, everywhere });
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  };

  const signOut = async (
    everywhere: boolean,
    confirm: string,
    shown: SignOutPlan,
  ) => {
    setStage(null);
    try {
      await auth.signOut({ everywhere, confirm, shown });
      haptic("confirm");
      toSignIn();
    } catch (error) {
      // Not what the dialog said any more: ask again.
      if (error instanceof SignOutNeedsConfirmation)
        setStage({ step: "signOut", plan: error.plan, everywhere });
      // Everywhere and the server refused, or something here didn't go.
      else {
        haptic("reject");
        snackbar.show({ message: removalNote(error) });
      }
    }
  };

  // The dialog stays open: the backup or the export comes before SUPPRIMER.
  const fileAction = async (kind: "backup" | "export") => {
    const port = localDataPort();
    const note = await fileActionNote(
      kind,
      kind === "backup" ? port.saveBackup : port.exportPlain,
    );
    if (note) snackbar.show({ message: note });
  };

  const deleteAccount = async () => {
    setStage(null);
    try {
      await auth.deleteAccount();
      haptic("confirm");
      setStage({ step: "keepData", failed: false });
    } catch (error) {
      failed(error);
    }
  };

  const forgetThisPhone = async (confirm = "", shown?: SignOutPlan) => {
    setStage(null);
    try {
      await auth.forgetThisPhone({ confirm, shown });
      haptic("confirm");
      toSignIn();
    } catch (error) {
      if (error instanceof SignOutNeedsConfirmation)
        setStage({ step: "forget", plan: error.plan });
      else {
        haptic("reject");
        // Something of it went: signing in and out again removes the rest.
        if (error instanceof CleanupAfterWipeError)
          snackbar.show({ message: removalNote(error) });
        else setStage({ step: "keepData", failed: true });
      }
    }
  };

  const showWords = () => {
    setStage(null);
    router.push("/phrase?after=back");
  };

  return (
    <>
      <Arrive index={5}>
        <SettingsSection title={C.section}>
          <View
            accessible
            accessibilityLabel={`${user.name}, ${user.email}`}
            style={styles.identity}
          >
            {user.pictureUrl ? (
              <Image
                source={{ uri: user.pictureUrl }}
                style={styles.picture}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <View style={styles.picture}>
                <Icon
                  name="account_circle"
                  color={colors.onSurfaceVariant}
                  size={size.avatar}
                />
              </View>
            )}
            <View style={styles.text}>
              <Text
                style={[textStyle("bodyLarge"), { color: colors.onSurface }]}
              >
                {user.name}
              </Text>
              <Text
                style={[
                  textStyle("bodyMedium"),
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {user.email}
              </Text>
            </View>
          </View>
          <SettingsRow
            testID="account-sign-out"
            label={C.signOut}
            icon="logout"
            busy={busy === "signOut"}
            onPress={() => void startSignOut(false)}
          />
          <SettingsRow
            testID="account-sign-out-everywhere"
            label={C.signOutEverywhere}
            icon="devices"
            busy={busy === "everywhere"}
            disabled={rows.everywhere.disabled}
            disabledNote={C.onlineOnly}
            onPress={() => void startSignOut(true)}
          />
          <SettingsRow
            testID="account-delete"
            label={C.deleteAccount}
            icon="person_remove"
            disabled={rows.remove.disabled}
            disabledNote={C.onlineOnly}
            onPress={() => setStage({ step: "delete" })}
          />
        </SettingsSection>
      </Arrive>
      {stage?.step === "signOut" ? (
        <SignOutDialog
          dialog={signOutDialog(stage.plan)}
          onConfirm={(typed) =>
            void signOut(stage.everywhere, typed, stage.plan)
          }
          onBackup={() => void fileAction("backup")}
          onExport={() => void fileAction("export")}
          onShowWords={showWords}
          onClose={() => setStage(null)}
        />
      ) : null}
      {stage?.step === "forget" ? (
        <SignOutDialog
          dialog={forgetDialog(stage.plan)}
          onConfirm={(typed) => void forgetThisPhone(typed, stage.plan)}
          onBackup={() => void fileAction("backup")}
          onExport={() => void fileAction("export")}
          onShowWords={showWords}
          onClose={() => setStage(null)}
        />
      ) : null}
      {stage?.step === "delete" ? (
        <DeleteAccountDialog
          onConfirm={() => void deleteAccount()}
          onClose={() => setStage(null)}
        />
      ) : null}
      {stage?.step === "keepData" ? (
        <KeepDataDialog
          failed={stage.failed}
          onRemove={() => void forgetThisPhone()}
          onKeep={() => setStage(null)}
        />
      ) : null}
    </>
  );
}

// The 40 dp picture centred on the rows' 24 dp icons below: its name and
// address start on the block's text column (AM18).
const AROUND_PICTURE = space[4] + (size.icon - size.avatar) / 2;

const styles = StyleSheet.create({
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: AROUND_PICTURE,
    paddingLeft: AROUND_PICTURE,
    paddingRight: space[4],
    paddingVertical: space[3],
    minHeight: size.listTwoLine,
  },
  picture: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: size.avatar / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
