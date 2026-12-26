import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSession } from "../session";
import { useT } from "../components/useT";
import { LOCALES } from "../i18n";
import { colors, spacing } from "../theme";

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { locale, setLocale, demo, enableDemo, disableDemo, paired, unpair, lockNow } =
    useSession();
  const t = useT(locale);
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Pressable onPress={onBack} accessibilityRole="button">
        <Text style={styles.back}>{t("back")}</Text>
      </Pressable>
      <Text style={styles.title}>{t("settings")}</Text>

      <View style={styles.card}>
        <Text style={styles.label}>{t("language")}</Text>
        <View style={styles.row}>
          {LOCALES.map((value) => (
            <Pressable
              key={value}
              style={[styles.chip, locale === value && styles.chipActive]}
              onPress={() => setLocale(value)}
              accessibilityRole="button"
            >
              <Text style={[styles.chipText, locale === value && styles.chipTextActive]}>
                {value.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>{t("demoMode")}</Text>
        <Text style={styles.body}>{t("demoNotice")}</Text>
        <Pressable style={styles.secondary} onPress={() => (demo ? disableDemo() : enableDemo())}>
          <Text style={styles.secondaryText}>{demo ? t("leaveDemo") : t("demoMode")}</Text>
        </Pressable>
      </View>

      {paired && !demo && (
        <View style={styles.card}>
          <Text style={styles.label}>{t("unpair")}</Text>
          <Text style={styles.body}>{t("unpairHint")}</Text>
          <Pressable style={styles.dangerButton} onPress={() => void unpair()}>
            <Text style={styles.dangerText}>{t("unpair")}</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={lockNow}>
            <Text style={styles.secondaryText}>{t("unlockTitle")}</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>{t("supportPrivacy")}</Text>
        <Text style={styles.body}>{t("privacyBody")}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.lg, gap: spacing.md },
  back: { color: colors.primary, fontSize: 16 },
  title: { fontSize: 28, fontWeight: "700", color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  label: { fontSize: 14, fontWeight: "700", color: colors.muted, textTransform: "uppercase" },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  row: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryText: { color: "#fff", fontWeight: "600" },
  secondary: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryText: { color: colors.primary, fontWeight: "600" },
  dangerButton: {
    backgroundColor: colors.dangerBg,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  dangerText: { color: colors.danger, fontWeight: "600" },
});
