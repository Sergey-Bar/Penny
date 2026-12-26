import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSession } from "../session";
import { useT } from "../components/useT";
import { parsePairingQrText, validateCompanionHost } from "../security/host";
import { colors, spacing } from "../theme";

export function PairingScreen({ onPaired }: { onPaired: () => void }) {
  const { locale, pair, pairingBusy, pairingError } = useSession();
  const t = useT(locale);
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState(false);
  const [host, setHost] = useState("");
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("Mon téléphone");
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = async (input: {
    host: string;
    baseUrl: string;
    challenge: string;
    code: string;
  }) => {
    setLocalError(null);
    const ok = await pair(input, name);
    if (ok) onPaired();
  };

  const onScanned = async ({ data }: { data: string }) => {
    if (pairingBusy) return;
    const parsed = parsePairingQrText(data);
    if (!parsed.ok) {
      setLocalError(parsed.code === "invalid_host" ? "pairingHostInvalid" : "pairingInvalid");
      return;
    }
    await submit({
      host: parsed.host,
      baseUrl: parsed.baseUrl,
      challenge: parsed.challenge,
      code: parsed.code,
    });
  };

  const submitManual = async () => {
    const validated = validateCompanionHost(host);
    if (!validated.ok) {
      setLocalError("pairingHostInvalid");
      return;
    }
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(challenge.trim())) {
      setLocalError("pairingInvalid");
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setLocalError("pairingInvalid");
      return;
    }
    await submit({
      host: validated.host,
      baseUrl: validated.baseUrl,
      challenge: challenge.trim(),
      code: code.trim(),
    });
  };

  const errorKey = localError ?? pairingError;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{t("pairingTitle")}</Text>
      <Text style={styles.body}>{t("pairingBody")}</Text>
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder={t("deviceNameLabel")}
        accessibilityLabel={t("deviceNameLabel")}
        maxLength={60}
      />
      {errorKey && (
        <Text style={styles.error} accessibilityRole="alert">
          {t(errorKey as Parameters<typeof t>[0])}
        </Text>
      )}
      {!manual ? (
        <View style={styles.card}>
          {!permission?.granted ? (
            <Pressable style={styles.secondary} onPress={() => void requestPermission()}>
              <Text style={styles.secondaryText}>{t("scanQr")}</Text>
            </Pressable>
          ) : (
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={pairingBusy ? undefined : (result) => void onScanned(result)}
            />
          )}
          <Pressable style={styles.linkButton} onPress={() => setManual(true)}>
            <Text style={styles.linkText}>{t("manualEntry")}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.label}>{t("hostLabel")}</Text>
          <TextInput
            style={styles.input}
            value={host}
            onChangeText={setHost}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            placeholder={t("hostPlaceholder")}
            accessibilityLabel={t("hostLabel")}
          />
          <Text style={styles.label}>{t("challengeLabel")}</Text>
          <TextInput
            style={styles.input}
            value={challenge}
            onChangeText={setChallenge}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={t("challengeLabel")}
          />
          <Text style={styles.label}>{t("codeLabel")}</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            accessibilityLabel={t("codeLabel")}
          />
          <Pressable
            style={[styles.primary, pairingBusy && styles.disabled]}
            disabled={pairingBusy}
            onPress={() => void submitManual()}
          >
            <Text style={styles.primaryText}>
              {pairingBusy ? t("checkingNotice") : t("pairAction")}
            </Text>
          </Pressable>
          <Pressable style={styles.linkButton} onPress={() => setManual(false)}>
            <Text style={styles.linkText}>{t("scanQr")}</Text>
          </Pressable>
        </View>
      )}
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
  body: { fontSize: 16, lineHeight: 23, color: colors.text },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  camera: { height: 280, borderRadius: 12, overflow: "hidden" },
  primary: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  secondary: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },
  secondaryText: { color: colors.primary, fontSize: 16, fontWeight: "600" },
  linkButton: { paddingVertical: 10, alignItems: "center" },
  linkText: { color: colors.primary, fontSize: 15 },
  error: {
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    padding: spacing.md,
    borderRadius: 10,
  },
  disabled: { opacity: 0.6 },
});
