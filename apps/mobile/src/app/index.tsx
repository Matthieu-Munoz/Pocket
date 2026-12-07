import type { Health } from "@pocket/shared";
import { useEffect, useState } from "react";
import { StyleSheet, Text, useColorScheme, View } from "react-native";
import { API_URL, fetchHealth } from "@/lib/api";

export default function Home() {
  const dark = useColorScheme() === "dark";
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch((e: unknown) => setError(String(e)));
  }, []);

  const fg = dark ? "#ededed" : "#171717";
  return (
    <View
      style={[styles.root, { backgroundColor: dark ? "#0a0a0a" : "#ffffff" }]}
    >
      <Text style={[styles.title, { color: fg }]}>Pocket</Text>
      <Text style={[styles.muted, { color: fg }]}>
        {health
          ? `API ${health.status} · db ${health.db} · ${health.version}`
          : (error ?? `Connecting to ${API_URL}…`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  title: { fontSize: 36, fontWeight: "600" },
  muted: { opacity: 0.6, paddingHorizontal: 24, textAlign: "center" },
});
