import React, { createContext, useContext, useEffect, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Text } from "./themedText";
import { ui } from "./figmaTheme";
import labels from "./mobileLabels.json";
import { useAppStore } from "./store";

type Locale = "en" | "hi" | "te";
const languages = { en: "English", hi: "हिन्दी", te: "తెలుగు" };
const Language = createContext<{
  chosen?: boolean;
  locale: Locale;
  choose: (value: Locale) => void;
}>({ locale: "en", choose: () => {} });
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const id = useAppStore((s) => s.user?.id);
  const key = id ? "language." + id : "";
  const [saved, setSaved] = useState({ key: "", value: "en" as Locale });
  const locale = saved.key === key ? saved.value : "en";
  useEffect(() => {
    let active = true;
    if (key)
      SecureStore.getItemAsync(key)
        .then((value) => {
          if (active && (value === "hi" || value === "te" || value === "en"))
            setSaved({ key, value });
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [key]);
  async function choose(value: Locale) {
    if (!key) return;
    try {
      await SecureStore.setItemAsync(key, value);
      setSaved({ key, value });
    } catch {
      Alert.alert("Could not save language. Please try again.");
    }
  }
  return (
    <Language.Provider value={{ locale, choose, chosen: saved.key === key }}>
      {children}
    </Language.Provider>
  );
}
export function useLabels() {
  const { locale } = useContext(Language);
  return (value: string) =>
    locale === "en"
      ? value
      : (labels as Record<string, string[]>)[value.toLowerCase()]?.[
          locale === "hi" ? 0 : 1
        ] || value;
}
export function LanguageChoice() {
  const { locale, choose } = useContext(Language);
  const t = useLabels();
  return (
    <View style={{ gap: 10, paddingVertical: 12 }}>
      <Text style={{ color: ui.ink, fontWeight: "600" }}>{t("Language")}</Text>
      <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
        {(Object.keys(languages) as Locale[]).map((code) => (
          <Pressable
            key={code}
            accessibilityRole="radio"
            accessibilityState={{ checked: locale === code }}
            onPress={() => choose(code)}
            style={{
              padding: 12,
              borderRadius: 14,
              backgroundColor: locale === code ? ui.primary : ui.accent,
            }}
          >
            <Text style={{ color: locale === code ? ui.white : ui.ink }}>
              {languages[code]}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function useWorkspaceLanguage(origin: string) {
  const { locale, chosen } = useContext(Language);
  const id = useAppStore((s) => s.user?.id);
  if (!id || !chosen) return "";
  const cookie = "kshana_language_" + encodeURIComponent(id) + "=" + locale;
  return (
    "(function(){if(location.origin!==" +
    JSON.stringify(origin) +
    ")return;var desired=" +
    JSON.stringify(cookie) +
    ";if(!document.cookie.split(/; */).includes(desired)){document.cookie=desired+'; Path=/; SameSite=Lax; Secure';if(document.cookie.split(/; */).includes(desired))location.reload()}})();true;"
  );
}
