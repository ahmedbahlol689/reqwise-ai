import { Preferences } from "@/components/preferences";
import { preferences } from "@/lib/ui-preferences";
import type { Metadata } from "next";
import "./globals.css";
import "./preferences.css";
import "./foundation.css";

export const metadata: Metadata = {
  
  title: "ReqWise AI · Intelligent requirements engineering",
  description: "Turn project descriptions into reviewable software engineering artifacts.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { language, theme } = await preferences();
  return <html lang={language} dir={language === "ar" ? "rtl" : "ltr"} data-theme={theme}><body><Preferences language={language} theme={theme}>{children}</Preferences></body></html>;
}
