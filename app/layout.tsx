import type { Metadata } from "next";
import "./globals.css";
import { LanguageProvider } from "@/components/language-provider";

export const metadata: Metadata = {
  title: "iG Study — Private Academic Workspace",
  description: "A private, organized home for your college materials, recordings, and notes.",
  applicationName: "iG Study",
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-theme="dark" suppressHydrationWarning><body><LanguageProvider>{children}</LanguageProvider></body></html>;
}
