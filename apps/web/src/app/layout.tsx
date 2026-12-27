import type { Metadata, Viewport } from "next";
import { Source_Sans_3, Titillium_Web } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import { APP_NAME } from "@/brand";
import { getTheme } from "@/server/display-settings";
import "./globals.css";

// Downloaded by the build and served from our own address (ADR 0015).
const titillium = Titillium_Web({
  weight: ["600", "700"],
  subsets: ["latin"],
  variable: "--font-titillium",
});
const sourceSans = Source_Sans_3({ subsets: ["latin"], variable: "--font-source-sans" });

export const metadata: Metadata = { title: { default: APP_NAME, template: `%s · ${APP_NAME}` } };
// Lets the bars reach the edges of a phone's screen. They pad themselves by the safe area.
export const viewport: Viewport = { viewportFit: "cover" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, theme, { errors, shell, signIn }] = await Promise.all([
    getLocale(),
    getTheme(),
    getMessages(),
  ]);
  return (
    <html
      lang={locale}
      data-theme={theme}
      className={`${titillium.variable} ${sourceSans.variable}`}
    >
      <body>
        {/* Every visitor can read these, signed out too: only what client components use. */}
        <NextIntlClientProvider messages={{ errors, shell, signIn }}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
