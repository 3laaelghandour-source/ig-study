"use client";

import { Languages } from "lucide-react";
import { useLanguage } from "@/components/language-provider";

export default function LanguageSwitch() {
  const { language, setLanguage } = useLanguage();
  return <button type="button" className="secondary-btn" onClick={() => setLanguage(language === "ar" ? "en" : "ar")} aria-label={language === "ar" ? "Switch to English" : "التبديل إلى العربية"}>
    <Languages size={14}/>{language === "ar" ? "English" : "العربية"}
  </button>;
}
