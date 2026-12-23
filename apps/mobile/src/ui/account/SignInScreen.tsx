// Connexion (screens/sign-in.md § Android layout): the full-screen brand
// surface with the mark and the wordmark, _Ton budget personnel_, the one
// note slot, Google's button and _Confidentialité_. Shown at launch when
// nobody has signed in on this phone, after a sign-out, and from Home's
// _Se reconnecter_ when the session expired (the app works meanwhile).
import { WORDMARK } from "@pocket/shared";
import { corner, size, space } from "@pocket/tokens";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { API_URL } from "@/data/api";
import {
  auth,
  devSignInAvailable,
  type SignInResult,
  useSession,
} from "@/data/auth";
import { textStyle } from "../fonts";
import { PocketMark } from "../pocket/PocketMark";
import { Arrival, Arrive } from "../system/Arrive";
import { Button } from "../system/Button";
import { Icon } from "../system/Icon";
import { Reveal } from "../system/Reveal";
import { useSnackbar } from "../system/snackbar";
import { useSnackbarPanel } from "../system/snackbar/panel";
import { TextField } from "../system/TextField";
import { useTheme } from "../theme";
import { signInNote, signInWhileBusy } from "./account-model";
import { ACCOUNT_COPY as C } from "./copy";
import { GoogleButton } from "./GoogleButton";

const [, , WORDMARK_W, WORDMARK_H] = WORDMARK.viewBox.split(" ").map(Number);
const WORDMARK_WIDTH = 168;

/** Where a sign-in lands: back where _Se reconnecter_ came from, or Home. */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function SignInScreen() {
  const { pocket } = useTheme();
  const insets = useSafeAreaInsets();
  const state = useSession();
  const snackbar = useSnackbar();
  const onPanelLayout = useSnackbarPanel({ rides: false });
  const [result, setResult] = useState<SignInResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const dev = devSignInAvailable(__DEV__);
  const note = signInNote(result, state);

  const signIn = async () => {
    if (busy) return;
    setResult(null);
    // Busy always ends, even when the sign-in throws.
    const outcome = await signInWhileBusy(setBusy, () =>
      dev && email.trim() !== ""
        ? auth.signInDev(email.trim())
        : auth.signInWithGoogle(),
    );
    setResult(outcome);
    if (!outcome.ok) return;
    if (outcome.deletionCancelled)
      snackbar.show({ message: C.deletionCancelled });
    leave();
  };

  return (
    <View style={[styles.page, { backgroundColor: pocket.brand }]}>
      <StatusBar style="light" />
      <Arrival>
        <Arrive index={0} style={[styles.brand, { paddingTop: insets.top }]}>
          <PocketMark size={64} body={pocket.onBrand} bar={pocket.highlight} />
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel="Pocket"
          >
            <Svg
              width={WORDMARK_WIDTH}
              height={(WORDMARK_WIDTH * (WORDMARK_H ?? 1)) / (WORDMARK_W ?? 1)}
              viewBox={WORDMARK.viewBox}
            >
              <Path d={WORDMARK.d} fill={pocket.onBrand} />
            </Svg>
          </View>
          <Text
            style={[
              textStyle("bodyLarge"),
              styles.center,
              { color: pocket.brandPencil },
            ]}
          >
            {C.tagline}
          </Text>
        </Arrive>
        <View
          onLayout={onPanelLayout}
          style={{ paddingBottom: insets.bottom + space[8] }}
        >
          <Arrive index={1} style={styles.actions}>
            <Reveal open={Boolean(note)} gap={space[3]}>
              <View
                accessibilityLiveRegion="polite"
                testID="sign-in-note"
                style={[styles.note, { borderColor: pocket.brandPencil }]}
              >
                <Icon name="info" color={pocket.onBrand} />
                <Text
                  style={[
                    textStyle("bodyMedium"),
                    styles.noteText,
                    { color: pocket.onBrand },
                  ]}
                >
                  {note}
                </Text>
              </View>
            </Reveal>
            {dev ? (
              <View style={styles.full}>
                <TextField
                  label={C.devEmail}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  inputProps={{ autoCapitalize: "none", autoCorrect: false }}
                  testID="sign-in-dev-email"
                />
              </View>
            ) : null}
            <GoogleButton
              testID="sign-in-google"
              busy={busy}
              onPress={signIn}
            />
            <Button
              variant="text"
              tone="onBrand"
              label={C.privacy}
              style={styles.privacy}
              onPress={() => {
                void Linking.openURL(`${API_URL}/confidentialite`);
              }}
            />
          </Arrive>
        </View>
      </Arrival>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  brand: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space[3],
    paddingHorizontal: space[8],
  },
  center: { textAlign: "center" },
  // Each part says its own place across it (`alignSelf`).
  actions: {
    gap: space[3],
    paddingHorizontal: space[4],
  },
  full: { alignSelf: "stretch" },
  privacy: { alignSelf: "center" },
  note: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[3],
    borderWidth: size.hairline,
    borderRadius: corner.medium,
    padding: space[3],
  },
  noteText: { flexShrink: 1, flexGrow: 1, flexBasis: 0 },
});
