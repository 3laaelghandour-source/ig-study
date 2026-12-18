import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import "./mobile-glass.css";
import "./library-redesign.css";
import "./library-explorer.css";
import "./responsive-system.css";
import { LanguageProvider } from "@/components/language-provider";

export const metadata: Metadata = {
  title: "iG Study — Private Academic Workspace",
  description: "A private, organized home for your college materials, recordings, and notes.",
  applicationName: "iG Study",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl" data-theme="dark" suppressHydrationWarning>
    <head>
      <Script id="ig-study-preferences" strategy="beforeInteractive">{`
        try {
          const language = localStorage.getItem("ig-study-language") === "en" ? "en" : "ar";
          document.documentElement.lang = language;
          document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
          const theme = localStorage.getItem("ig-study-theme-v2");
          if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
        } catch {}
      `}</Script>
    </head>
    <body><LanguageProvider>{children}</LanguageProvider></body>
  </html>;
}
