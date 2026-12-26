import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { obtenerRecordatoriosTarjetas } from "@/application/use-cases/card-use-cases";
import { obtenerTasaVigente } from "@/application/use-cases/settings-use-cases";
import { AppShell } from "@/components/layout/app-shell";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";
import "./globals.css";

const fontSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const fontMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Moni — Finanzas Personales y Flujo de Caja (Honduras)",
  description:
    "Control personal de liquidez, tarjetas de crédito bimoneda (HNL/USD), hoja de posición, proyección de flujo de caja y registro por voz.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const deps = getMoniDeps();
  const today = deps.clock.today();

  const [accounts, cards, categories, rateRes, reminders] = await Promise.all([
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.categories.list(),
    obtenerTasaVigente(deps, today),
    obtenerRecordatoriosTarjetas(deps),
  ]);

  const effectiveRateScaled = rateRes.ok ? rateRes.value.rateScaled : 254800;
  const effectiveRateDate = rateRes.ok ? rateRes.value.effectiveDate : today;

  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${fontSans.variable} ${fontMono.variable}`}
    >
      <body className="font-sans min-h-screen">
        <ThemeProvider>
          <AppShell
            today={today}
            effectiveRateScaled={effectiveRateScaled}
            effectiveRateDate={effectiveRateDate}
            accounts={accounts}
            cards={cards}
            categories={categories}
            reminderEvents={reminders.upcomingEvents}
          >
            {children}
          </AppShell>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
