import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, spacing } from "../theme";
import { useSession } from "../session";
import { useT } from "../components/useT";

export function PrivacyScreen({ onContinue }: { onContinue: () => void }) {
  const { locale } = useSession();
  const t = useT(locale);
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{t("privacyTitle")}</Text>
      <Text style={styles.body}>{t("privacyBody")}</Text>
      <View style={styles.card}>
        {t("privacyPoints")
          .split("\n")
          .map((line) => (
            <Text key={line} style={styles.point}>
              • {line}
            </Text>
          ))}
      </View>
      <Pressable style={styles.primary} onPress={onContinue} accessibilityRole="button">
        <Text style={styles.primaryText}>{t("continue")}</Text>
      </Pressable>
      <Text style={styles.small}>{t("privacyTitle")}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.background,
    flexGrow: 1,
  },
  title: { fontSize: 26, fontWeight: "700", color: colors.text },
  body: { fontSize: 16, lineHeight: 24, color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  point: { fontSize: 15, lineHeight: 22, color: colors.text },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  primaryText: { color: "#fff", fontSize: 17, fontWeight: "600" },
  small: { color: colors.muted, fontSize: 12 },
});
