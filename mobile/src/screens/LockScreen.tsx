import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSession } from "../session";
import { useT } from "../components/useT";
import { colors, spacing } from "../theme";

export function LockScreen() {
  const { locale, unlock, unpair } = useSession();
  const t = useT(locale);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t("unlockTitle")}</Text>
      <Text style={styles.body}>{t("unlockBody")}</Text>
      <Pressable style={styles.primary} onPress={() => void unlock()} accessibilityRole="button">
        <Text style={styles.primaryText}>{t("unlockAction")}</Text>
      </Pressable>
      <Pressable onPress={() => void unpair()} style={styles.secondary}>
        <Text style={styles.secondaryText}>{t("unpair")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.background,
  },
  title: { fontSize: 26, fontWeight: "700", color: colors.text },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  secondary: { paddingVertical: 12, alignItems: "center" },
  secondaryText: { color: colors.muted, fontSize: 15 },
});
