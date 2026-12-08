// Login (screens/login.md, Android layout): glyph, wordmark, one password
// field, one filled button, centered above the keyboard. An expired session
// lands here with _Ta session a expiré. Reconnecte-toi._ above the field.
import type { TextFieldRef } from "@expo/ui/jetpack-compose";
import { ERROR_MESSAGES } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signIn, useSession } from "@/data/auth";
import { COPY } from "@/ui/copy";
import { textStyle } from "@/ui/fonts";
import { IDLE, type LoginFeedback, loginFeedback } from "@/ui/login-form";
import { Button } from "@/ui/system/Button";
import { TextField } from "@/ui/system/TextField";
import { useTheme } from "@/ui/theme";

const GLYPH = require("@/assets/brand/pocket-glyph.svg");
const WORDMARK = require("@/assets/brand/wordmark.svg");
/** wordmark.svg's aspect ratio (viewBox 6781.06 × 1893.048). */
const WORDMARK_RATIO = 6781.06 / 1893.048;
const GLYPH_SIZE = 48;
const WORDMARK_HEIGHT = space[8];

export default function Login() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { expired } = useSession();
  const field = useRef<TextFieldRef>(null);
  const password = useRef("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<LoginFeedback>(IDLE);
  const [locked, setLocked] = useState(false);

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
        // Wrong password: keep the value, selected, so retyping replaces it.
        await field.current?.focus();
        await field.current?.setSelection(0, password.current.length);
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

  return (
    <KeyboardAvoidingView
      behavior="height"
      style={[styles.root, { backgroundColor: colors.surface }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.visuallyHidden}>
          {COPY.login.heading}
        </Text>
        <View style={styles.brand}>
          <Image
            source={GLYPH}
            tintColor={colors.primary}
            style={{ width: GLYPH_SIZE, height: GLYPH_SIZE }}
            accessible={false}
          />
          <Image
            source={WORDMARK}
            tintColor={colors.onSurface}
            style={{
              height: WORDMARK_HEIGHT,
              width: WORDMARK_HEIGHT * WORDMARK_RATIO,
            }}
            accessible
            accessibilityLabel={COPY.login.wordmark}
          />
        </View>

        <View style={styles.form}>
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
            imeAction="done"
            onChangeText={onChangeText}
            onSubmit={() => void submit()}
            errorText={feedback.fieldError}
            readOnly={submitting}
            testID="login-password"
          />
          {feedback.fieldError ? (
            // TalkBack reads the error out as soon as it appears.
            <Text
              accessibilityLiveRegion="assertive"
              style={styles.visuallyHidden}
            >
              {feedback.fieldError}
            </Text>
          ) : null}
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
  content: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: space[4],
  },
  brand: { alignItems: "center", gap: space[4] },
  form: { marginTop: space[12], gap: space[3] },
  button: { marginTop: space[6] },
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
  },
});
