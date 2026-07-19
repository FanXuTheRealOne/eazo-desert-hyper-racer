"use client";

import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { changeLocale, normalizeLocale } from "@/i18n";

export function LocaleControl() {
  const { t, i18n } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage || i18n.language) ?? "en-US";
  const nextLocale = locale === "zh-CN" ? "en-US" : "zh-CN";

  async function toggleLocale() {
    await changeLocale(nextLocale);
    window.dispatchEvent(new CustomEvent("racer-locale-changed"));
  }

  return (
    <button
      type="button"
      className="platform-action"
      data-control-id="global-language-toggle"
      aria-label={t("racer.languageAction")}
      title={t("racer.languageAction")}
      onClick={() => void toggleLocale()}
    >
      <Languages aria-hidden="true" />
      <small>{locale === "zh-CN" ? "EN" : "中文"}</small>
    </button>
  );
}
