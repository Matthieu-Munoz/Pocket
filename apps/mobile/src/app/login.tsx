// Login (screens/login.md, Android layout; rebrand spec § Brand surfaces): the
// top half is the Encre brand surface with the white wordmark and the mark
// with its yellow bar; below it one password field and the primary button.
// An expired session lands here with _Ta session a expiré. Reconnecte-toi._
// above the field.
import { ERROR_MESSAGES } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signIn, useSession } from "@/data/auth";
import { COPY } from "@/ui/copy";
import { textStyle } from "@/ui/fonts";
import { IDLE, type LoginFeedback, loginFeedback } from "@/ui/login-form";
import { PocketMark } from "@/ui/pocket/PocketMark";
import { useSplashTarget, type ViewInstance } from "@/ui/splash/target";
import { Button } from "@/ui/system/Button";
import { PocketShape } from "@/ui/system/PocketShape";
import { TextField } from "@/ui/system/TextField";
import { useTheme } from "@/ui/theme";

const WORDMARK = require("@/assets/brand/wordmark.svg");
/** wordmark.svg's aspect ratio (viewBox 6781.06 × 1893.048). */
const WORDMARK_RATIO = 6781.06 / 1893.048;
const MARK_SIZE = 64;
/** How far the brand surface's pocket curve dips at the bottom. */
const BRAND_CURVE = space[8];
const WORDMARK_HEIGHT = space[8];

export default function Login() {
  const { colors, pocket, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { expired } = useSession();
  const field = useRef<TextInputInstance>(null);
  const password = useRef("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<LoginFeedback>(IDLE);
  const [locked, setLocked] = useState(false);
  /** Bumped on a wrong password: the field takes focus once it's editable again. */
  const [refocus, setRefocus] = useState(0);
  // The animated splash shrinks into the brand surface on a cold start.
  const brand = useRef<ViewInstance>(null);
  useSplashTarget(brand, pocket.brand);

  // Too many attempts: the button stays disabled until the server's window ends.
  useEffect(() => {
    if (feedback.lockedForSeconds === null) return;
    setLocked(true);
    const timer = setTimeout(() => {
      setLocked(false);
      setFeedback(IDLE);
    }, feedback.lockedForSeconds * 1000);
    return () => clearTimeout(timer);
  }, [feedback.lockedForSeconds]);

  // Wrong password: keep the value, selected, so retyping replaces it. In an
  // effect, after the commit: the field is read-only while submitting, and a
  // read-only field won't take focus.
  useEffect(() => {
    if (refocus === 0) return;
    field.current?.focus();
    field.current?.setSelection(0, password.current.length);
  }, [refocus]);

  async function submit() {
    if (submitting || locked) return;
    setSubmitting(true);
    setFeedback(IDLE);
    try {
      await signIn(password.current);
      // The session gate swaps this screen for the tabs.
    } catch (error) {
      const next = loginFeedback(error);
      setFeedback(next);
      setSubmitting(false);
      if (next.fieldError && next.lockedForSeconds === null) {
        setRefocus((n) => n + 1);
      }
    }
  }

  function onChangeText(text: string) {
    password.current = text;
    // The first keystroke clears the error state.
    if (feedback.fieldError && feedback.lockedForSeconds === null)
      setFeedback(IDLE);
  }

  const note = textStyle("bodyMedium");
  // Light icons on Encre; dark ones on high-contrast dark's pale brand surface.
  const statusBar = scheme === "highContrastDark" ? "dark" : "light";

  return (
    <KeyboardAvoidingView
      behavior="height"
      style={[styles.root, { backgroundColor: colors.surface }]}
    >
      <StatusBar style={statusBar} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.visuallyHidden}>
          {COPY.login.heading}
        </Text>
        {/* The top half is the screen's one brand surface. */}
        <View ref={brand} collapsable={false} style={styles.brandTarget}>
          <PocketShape
            tone="brand"
            topRadius={0}
            depth={BRAND_CURVE}
            style={[styles.brand, { paddingTop: insets.top }]}
          >
            <PocketMark
              size={MARK_SIZE}
              body={pocket.onBrand}
              bar={pocket.heroSwipe}
            />
            <Image
              source={WORDMARK}
              tintColor={pocket.onBrand}
              style={{
                height: WORDMARK_HEIGHT,
                width: WORDMARK_HEIGHT * WORDMARK_RATIO,
              }}
              accessible
              accessibilityLabel={COPY.login.wordmark}
            />
          </PocketShape>
        </View>

        <View
          style={[styles.form, { paddingBottom: insets.bottom + space[6] }]}
        >
          {expired ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[note, { color: colors.onSurfaceVariant }]}
            >
              {ERROR_MESSAGES.unauthorized}
            </Text>
          ) : null}
          <TextField
            ref={field}
            label={COPY.login.password}
            password
            returnKeyType="go"
            onChangeText={onChangeText}
            onSubmit={() => void submit()}
            errorText={feedback.fieldError}
            errorLiveRegion="assertive"
            readOnly={submitting}
            testID="login-password"
          />
          <View style={styles.button}>
            <Button
              variant="primary"
              label={feedback.buttonLabel}
              onPress={() => void submit()}
              loading={submitting}
              disabled={locked}
              fullWidth
              testID="login-submit"
            />
          </View>
          {feedback.belowButton ? (
            <Text
              accessibilityLiveRegion="assertive"
              style={[note, { color: colors.onSurfaceVariant }]}
            >
              {feedback.belowButton}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1 },
  brandTarget: { flex: 1 },
  brand: {
    flex: 1,
    minHeight: 240,
    alignItems: "center",
    justifyContent: "center",
    gap: space[4],
    paddingBottom: BRAND_CURVE,
  },
  form: {
    flex: 1,
    gap: space[3],
    paddingTop: space[8],
    paddingHorizontal: space[4],
  },
  button: { marginTop: space[6] },
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
  },
});
