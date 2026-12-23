import React from "react";
import { Platform } from "react-native";
import { translate, type Locale } from "../i18n";

export function devicePlatform(): "ios" | "android" {
  return Platform.OS === "android" ? "android" : "ios";
}

export function useT(locale: Locale) {
  return React.useCallback(
    (key: Parameters<typeof translate>[1]) => translate(locale, key),
    [locale],
  );
}
