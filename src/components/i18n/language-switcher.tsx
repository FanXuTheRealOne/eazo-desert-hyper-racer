"use client";

import { Languages } from "lucide-react";
import { useTranslation } from "react-i18next";
import { changeLocale, normalizeLocale } from "@/i18n";

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage || i18n.language) ?? "en-US";
  const nextLocale = locale === "zh-CN" ? "en-US" : "zh-CN";

  return (
    <button
      type="button"
      data-control-id="global-language-toggle"
      className="inline-flex min-h-9 items-center gap-2 rounded border border-white/20 bg-black/55 px-3 text-xs text-white"
      aria-label={t("racer.languageAction")}
      onClick={() => void changeLocale(nextLocale)}
    >
      <Languages className="size-3.5" aria-hidden="true" />
      {locale === "zh-CN" ? "EN" : "中文"}
    </button>
  );
}
