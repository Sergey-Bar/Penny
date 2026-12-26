import React, { useEffect, useState } from "react";
import { AppState, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SessionProvider, useSession } from "./src/session";
import { PrivacyScreen } from "./src/screens/PrivacyScreen";
import { PairingScreen } from "./src/screens/PairingScreen";
import { SnapshotScreen } from "./src/screens/SnapshotScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { LockScreen } from "./src/screens/LockScreen";
import { colors, spacing } from "./src/theme";
import { useT } from "./src/components/useT";

function Root() {
  const { paired, ready, locked, demo, locale } = useSession();
  const t = useT(locale);
  const [screen, setScreen] = useState<"privacy" | "pairing" | "main" | "settings">("privacy");
  const [hidden, setHidden] = useState(AppState.currentState !== "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      setHidden(state !== "active");
    });
    return () => sub.remove();
  }, []);

  if (!ready) {
    return (
      <View style={styles.splash}>
        <Text style={styles.splashText}>{t("appName")}</Text>
      </View>
    );
  }

  if (paired && locked && !demo) {
    return (
      <SafeAreaView style={styles.flex}>
        <StatusBar style="dark" />
        <LockScreen />
      </SafeAreaView>
    );
  }

  const content = (() => {
    if (demo) {
      return screen === "settings" ? (
        <SettingsScreen onBack={() => setScreen("main")} />
      ) : (
        <SnapshotScreen onOpenSettings={() => setScreen("settings")} />
      );
    }
    if (!paired) {
      return screen === "pairing" ? (
        <PairingScreen onPaired={() => setScreen("main")} />
      ) : (
        <PrivacyScreen onContinue={() => setScreen("pairing")} />
      );
    }
    return screen === "settings" ? (
      <SettingsScreen onBack={() => setScreen("main")} />
    ) : (
      <SnapshotScreen onOpenSettings={() => setScreen("settings")} />
    );
  })();

  return (
    <SafeAreaView style={styles.flex}>
      <StatusBar style="dark" />
      {content}
      {hidden && (
        <View style={styles.privacyShield} pointerEvents="auto">
          <Text style={styles.splashText}>{t("appName")}</Text>
          <Pressable onPress={() => undefined}>
            <Text style={styles.shieldHint}>{t("readOnly")}</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  splash: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  splashText: { fontSize: 30, fontWeight: "700", color: colors.text },
  privacyShield: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  shieldHint: { color: colors.muted, fontSize: 14 },
});
