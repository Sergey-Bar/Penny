import React, { useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSession } from "../session";
import { useT } from "../components/useT";
import { formatDate, formatDecimalMoney, formatRelativeTime } from "../format";
import { colors, spacing } from "../theme";

export function SnapshotScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { locale, snapshot, snapshotState, refreshNow, demo, locked, revokeNotice } = useSession();
  const t = useT(locale);
  const state = snapshotState;
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const syncLabel =
    state.phase === "offline"
      ? t("offlineNotice")
      : state.phase === "locked"
        ? t("lockedNotice")
        : revokeNotice
          ? t("revokedNotice")
          : null;
  const syncStateLabel =
    snapshot?.sync.state === "ok"
      ? t("syncOk")
      : snapshot?.sync.state === "syncing"
        ? t("syncSyncing")
        : snapshot?.sync.state === "error"
          ? t("syncError")
          : t("syncNever");

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={state.phase === "loading"}
          onRefresh={() => void refreshNow()}
        />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>{t("appName")}</Text>
          <Text style={styles.badge}>{t("readOnly")}</Text>
        </View>
        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          style={styles.settingsButton}
        >
          <Text style={styles.settingsText}>{t("settings")}</Text>
        </Pressable>
      </View>

      {demo && <Text style={styles.demo}>{t("demoNotice")}</Text>}
      {locked && <Text style={styles.warning}>{t("lockedNotice")}</Text>}
      {revokeNotice && <Text style={styles.danger}>{t("revokedNotice")}</Text>}
      {syncLabel && !locked && !revokeNotice && <Text style={styles.warning}>{syncLabel}</Text>}

      {!snapshot ? (
        <View style={styles.card}>
          <Text style={styles.body}>
            {state.phase === "loading" || state.phase === "idle"
              ? t("checkingNotice")
              : t("offlineNotice")}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.label}>{t("netWorth")}</Text>
            <Text style={styles.big}>
              {formatDecimalMoney(
                snapshot.currencyView.netWorth.amount,
                "ILS",
                locale === "he" ? "he-IL" : `${locale}-FR`,
              )}
            </Text>
            <Text style={styles.muted}>{t("byCurrency")}</Text>
            {snapshot.currencyView.byCurrency.map((bucket) => (
              <View key={bucket.currency} style={styles.row}>
                <Text style={styles.rowLabel}>{bucket.currency}</Text>
                <Text style={styles.rowValue}>
                  {formatDecimalMoney(
                    bucket.amount,
                    bucket.currency,
                    locale === "he" ? "he-IL" : `${locale}-FR`,
                  )}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>{t("thisMonth")}</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("income")}</Text>
              <Text style={styles.rowValue}>
                {formatDecimalMoney(snapshot.month.income, "ILS", locale)}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("expense")}</Text>
              <Text style={styles.rowValue}>
                {formatDecimalMoney(snapshot.month.expense, "ILS", locale)}
              </Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("net")}</Text>
              <Text style={styles.rowValue}>
                {formatDecimalMoney(snapshot.month.net, "ILS", locale)}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>{t("budget")}</Text>
            {snapshot.month.budget ? (
              <>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>{t("budget")}</Text>
                  <Text style={styles.rowValue}>
                    {formatDecimalMoney(snapshot.month.budget.total, "ILS", locale)}
                  </Text>
                </View>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>{t("budgetRemaining")}</Text>
                  <Text style={styles.rowValue}>
                    {formatDecimalMoney(snapshot.month.budget.remaining, "ILS", locale)}
                  </Text>
                </View>
              </>
            ) : (
              <Text style={styles.muted}>{t("noBudget")}</Text>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>{t("goals")}</Text>
            <Text style={styles.body}>
              {snapshot.goals.count} · {formatDecimalMoney(snapshot.goals.saved, "ILS", locale)} /{" "}
              {formatDecimalMoney(snapshot.goals.target, "ILS", locale)}
            </Text>
            <Text style={styles.muted}>{t("goalsSummary")}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>{t("alerts")}</Text>
            <Text style={styles.body}>
              {snapshot.alerts.bySeverity.critical +
                snapshot.alerts.bySeverity.warning +
                snapshot.alerts.bySeverity.info}{" "}
              {t("alertsCount")}
            </Text>
            <Text style={styles.muted}>{t("alertsSummary")}</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("syncStatus")}</Text>
              <Text style={styles.rowValue}>{syncStateLabel}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("dataAsOf")}</Text>
              <Text style={styles.rowValue}>{formatDate(snapshot.dataAsOf, locale)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>{t("lastSynced")}</Text>
              <Text style={styles.rowValue}>
                {formatRelativeTime(
                  snapshot.sync.lastSuccessAt,
                  now || Date.parse(snapshot.generatedAt),
                  locale,
                )}
              </Text>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 28, fontWeight: "700", color: colors.text },
  badge: { color: colors.muted, fontSize: 13 },
  settingsButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  settingsText: { color: colors.primary, fontWeight: "600" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  big: { fontSize: 30, fontWeight: "700", color: colors.text },
  body: { fontSize: 16, color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 4,
    gap: spacing.sm,
  },
  rowLabel: { fontSize: 15, color: colors.muted },
  rowValue: { fontSize: 15, fontWeight: "600", color: colors.text },
  warning: {
    backgroundColor: colors.warningBg,
    color: colors.warning,
    padding: spacing.md,
    borderRadius: 10,
  },
  danger: {
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    padding: spacing.md,
    borderRadius: 10,
  },
  demo: {
    backgroundColor: "#eef3ff",
    color: colors.primary,
    padding: spacing.md,
    borderRadius: 10,
  },
});
