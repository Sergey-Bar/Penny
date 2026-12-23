"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { SettingCard } from "@/components/settings/section-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveAiConfig, testAiConfig } from "@/lib/api";

type CustomProvider = "openai_compatible" | "gemini_api" | "bedrock" | "vertex";

/**
 * The provider families that are not a fixed vendor: OpenAI-compatible endpoints, native Gemini,
 * Bedrock and Vertex. Save stores the encrypted secret; Test sends one tiny request without saving.
 */
export function CustomAiCard() {
  const t = useTranslations("settings.ai.custom");
  const [provider, setProvider] = useState<CustomProvider>("openai_compatible");
  const [fields, setFields] = useState({
    baseUrl: "",
    model: "",
    apiKey: "",
    region: "",
    project: "",
    accessKey: "",
    secretKey: "",
    sessionToken: "",
  });
  const [busy, setBusy] = useState<"save" | "test" | null>(null);

  const body = () => ({
    provider,
    ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim())),
  });

  async function run(action: "save" | "test") {
    setBusy(action);
    try {
      if (action === "save") {
        await saveAiConfig(body());
        toast.success(t("saved"));
      } else {
        await testAiConfig(body());
        toast.success(t("connected"));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("failed"));
    } finally {
      setBusy(null);
    }
  }

  const field = (id: keyof typeof fields, label: string, type = "text") => (
    <label className="grid gap-1 text-sm">
      {label}
      <Input
        type={type}
        value={fields[id]}
        onChange={(event) => setFields({ ...fields, [id]: event.target.value })}
      />
    </label>
  );

  return (
    <SettingCard title={t("title")} description={t("description")}>
      <div className="grid gap-3 p-4 pt-0 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          {t("provider")}
          <select
            className="h-9 rounded-md border border-input bg-background px-2"
            value={provider}
            onChange={(event) => setProvider(event.target.value as CustomProvider)}
          >
            <option value="openai_compatible">OpenAI-compatible</option>
            <option value="gemini_api">Google Gemini API</option>
            <option value="bedrock">AWS Bedrock</option>
            <option value="vertex">Google Vertex AI</option>
          </select>
        </label>
        {field("model", t("model"))}
        {provider === "openai_compatible" || provider === "gemini_api"
          ? field("baseUrl", t("baseUrl"))
          : null}
        {provider === "openai_compatible" || provider === "gemini_api" || provider === "vertex"
          ? field("apiKey", provider === "vertex" ? t("accessToken") : t("apiKey"), "password")
          : null}
        {provider === "bedrock" ? (
          <>
            {field("accessKey", t("accessKey"), "password")}
            {field("secretKey", t("secretKey"), "password")}
            {field("sessionToken", t("sessionToken"), "password")}
          </>
        ) : null}
        {provider === "bedrock" || provider === "vertex" ? field("region", t("region")) : null}
        {provider === "vertex" ? field("project", t("project")) : null}
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void run("test")}
          >
            {busy === "test" ? t("testing") : t("test")}
          </Button>
          <Button type="button" disabled={busy !== null} onClick={() => void run("save")}>
            {busy === "save" ? t("saving") : t("save")}
          </Button>
        </div>
        <p className="text-caption text-muted-foreground sm:col-span-2">{t("hint")}</p>
      </div>
    </SettingCard>
  );
}
