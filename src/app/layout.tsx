import type { Metadata } from "next";
import { Geist, Geist_Mono, Cinzel } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { I18nProvider } from "@/components/i18n/i18n-provider";
import { LaunchDialogs } from "@/components/tour/welcome-dialog";
import { TourProvider } from "@/components/tour/tour-provider";
import { BackupNoticeOnLaunch } from "@/components/shared/backup-notice";
import { UpdateNoticeOnLaunch } from "@/components/shared/update-notice";
import { getLocale, getTranslation } from "@/lib/i18n/server";
import { getTheme } from "@/lib/theme-server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

const cinzel = Cinzel({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getTranslation();
  return { title: t("page.app.title"), description: t("page.app.description") };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, theme] = await Promise.all([getLocale(), getTheme()]);
  return (
    <html
      lang={locale}
      data-theme={theme.id}
      data-mode={theme.mode}
      className={`${geistSans.variable} ${geistMono.variable} ${cinzel.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground">
        <I18nProvider locale={locale}>
          <TourProvider>
            {children}
            <LaunchDialogs />
            <UpdateNoticeOnLaunch />
            <BackupNoticeOnLaunch />
          </TourProvider>
        </I18nProvider>
        <Toaster richColors position="bottom-right" theme={theme.mode} />
      </body>
    </html>
  );
}
