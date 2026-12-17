"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

export type AppLanguage = "en" | "ar";

type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  t: (english: string, arabic: string) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>("ar");

  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      let nextLanguage: AppLanguage = "ar";
      try {
        const saved = window.localStorage.getItem("ig-study-language");
        if (saved === "ar" || saved === "en") nextLanguage = saved;
      } catch {}
      initialized.current = true;
      document.documentElement.dir = nextLanguage === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = nextLanguage;
      if (nextLanguage !== language) setLanguageState(nextLanguage);
      try { window.localStorage.setItem("ig-study-language", nextLanguage); } catch {}
      return;
    }
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
    try { window.localStorage.setItem("ig-study-language", language); } catch {}
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage: (next) => setLanguageState(next),
    t: (english, arabic) => language === "ar" ? arabic : english
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider.");
  return value;
}
