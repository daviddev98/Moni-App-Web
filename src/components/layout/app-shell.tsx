"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BookOpen,
  CreditCard as CardIcon,
  LayoutDashboard,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { CardReminderNotifier } from "@/components/cards/card-reminder-notifier";
import { PwaInstallButton } from "@/components/pwa/pwa-register";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { VoiceEntryModal } from "@/components/voice/voice-entry-modal";
import type { Account } from "@/domain/finance/account";
import type { CardReminderEvent } from "@/domain/finance/card-reminders";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import { cn, fmtDateShort, fmtRate } from "@/lib/utils";

interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: React.ComponentType<{ className?: string }>;
  readonly badgeCount?: number;
}

interface AppShellProps {
  readonly children: React.ReactNode;
  readonly today: string;
  readonly effectiveRateScaled: number;
  readonly effectiveRateDate: string;
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly categories: readonly Category[];
  readonly reminderEvents: readonly CardReminderEvent[];
}

export function AppShell({
  children,
  today,
  effectiveRateScaled,
  effectiveRateDate,
  accounts,
  cards,
  categories,
  reminderEvents,
}: AppShellProps) {
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [voiceOpen, setVoiceOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);

  const urgentCount = reminderEvents.length;

  const navItems: readonly NavItem[] = [
    { href: "/", label: "Dashboard", shortLabel: "Inicio", icon: LayoutDashboard },
    { href: "/posicion", label: "Hoja de posición", shortLabel: "Posición", icon: BookOpen },
    { href: "/movimientos", label: "Movimientos", shortLabel: "Movs", icon: ArrowLeftRight },
    { href: "/cuentas", label: "Cuentas", shortLabel: "Cuentas", icon: Wallet },
    {
      href: "/tarjetas",
      label: "Tarjetas",
      shortLabel: "Tarjetas",
      icon: CardIcon,
      badgeCount: urgentCount,
    },
    { href: "/proyeccion", label: "Proyección", shortLabel: "Proyección", icon: TrendingUp },
    { href: "/configuracion", label: "Categorías y Config.", shortLabel: "Config", icon: Settings },
    { href: "/auditoria", label: "Bitácora", shortLabel: "Auditoría", icon: ShieldCheck },
  ];

  // Keyboard shortcut Alt+V to open voice entry quickly
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.altKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        setVoiceOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const mobilePrimaryNav = [
    { href: "/", label: "Inicio", icon: LayoutDashboard },
    { href: "/movimientos", label: "Movs", icon: ArrowLeftRight },
    { href: "/tarjetas", label: "Tarjetas", icon: CardIcon, badgeCount: urgentCount },
    { href: "/proyeccion", label: "Proyección", icon: TrendingUp },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col lg:flex-row">
      {/* In-app Card Reminder Toast Notifier */}
      <CardReminderNotifier today={today} events={reminderEvents} />

      {/* Desktop & Tablet Sidebar */}
      <aside
        className={cn(
          "no-print hidden md:flex md:flex-col border-r border-border bg-card/80 backdrop-blur-sm shrink-0 sticky top-0 h-screen transition-all duration-200",
          sidebarCollapsed ? "md:w-[76px]" : "md:w-64"
        )}
      >
        <div className="flex h-16 items-center justify-between px-4 border-b border-border">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-lg shadow-sm">
              M
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="font-bold text-base tracking-tight leading-none">Moni</p>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  Finanzas Honduras
                </p>
              </div>
            )}
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? "Expandir barra lateral" : "Colapsar barra lateral"}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={sidebarCollapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  sidebarCollapsed && "justify-center px-2"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate flex-1">{item.label}</span>}
                {!sidebarCollapsed && item.badgeCount ? (
                  <Badge
                    variant={active ? "secondary" : "warning"}
                    className="h-5 min-w-5 justify-center px-1.5 text-[10px]"
                  >
                    {item.badgeCount}
                  </Badge>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-border p-3 space-y-2.5">
          {!sidebarCollapsed && (
            <Link
              href="/configuracion"
              className="block rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs hover:bg-muted transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Tasa USD→HNL</span>
                <span className="font-semibold tabular-nums">
                  L {fmtRate(effectiveRateScaled, 2)}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Vigente desde {fmtDateShort(effectiveRateDate)}
              </p>
            </Link>
          )}
          <div className={cn("flex items-center", sidebarCollapsed ? "justify-center" : "justify-between")}>
            {!sidebarCollapsed && <span className="text-xs text-muted-foreground">Apariencia</span>}
            <ThemeToggle compact={sidebarCollapsed} />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 md:px-6 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="flex md:hidden items-center gap-2 shrink-0">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-base">
                M
              </div>
              <span className="font-bold text-base tracking-tight">Moni</span>
            </Link>
            <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground">
              <span className="rounded-full bg-secondary px-2.5 py-1 font-medium text-secondary-foreground tabular-nums">
                USD 1 = L {fmtRate(effectiveRateScaled, 4)}
              </span>
              <span className="hidden xl:inline">· Hoy: {fmtDateShort(today)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PwaInstallButton className="gap-1.5 rounded-xl" />
            <Button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="hidden sm:inline-flex gap-2 rounded-xl shadow-sm"
              aria-label="Registrar movimiento por voz"
            >
              <Mic className="h-4 w-4" />
              <span>Dictar movimiento</span>
              <kbd className="hidden xl:inline-flex items-center rounded bg-primary-foreground/20 px-1.5 py-0.5 text-[10px] font-mono">
                Alt+V
              </kbd>
            </Button>
            <ThemeToggle compact />
          </div>
        </header>

        {/* Page Main */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 py-5 pb-28 md:px-6 md:py-6 md:pb-8 print-container">
          {children}
        </main>
      </div>

      {/* Mobile Floating Microphone Button */}
      <button
        type="button"
        onClick={() => setVoiceOpen(true)}
        aria-label="Registrar movimiento por voz"
        className="no-print md:hidden fixed right-4 bottom-20 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring"
      >
        <Mic className="h-6 w-6" />
      </button>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegación móvil"
        className="no-print md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center px-1">
          {mobilePrimaryNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-lg px-1 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {item.badgeCount ? (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">
                      {item.badgeCount}
                    </span>
                  ) : null}
                </div>
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}

          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Abrir más opciones"
                className="flex flex-col items-center justify-center gap-0.5 min-h-11 rounded-lg px-1 text-[11px] font-medium text-muted-foreground"
              >
                <Menu className="h-5 w-5" />
                <span>Más</span>
              </button>
            </SheetTrigger>
            <SheetContent side="bottom" className="pb-8">
              <SheetHeader>
                <SheetTitle>Menú de Moni</SheetTitle>
                <SheetDescription>
                  Tasa vigente: L {fmtRate(effectiveRateScaled, 4)} · Hoy {fmtDateShort(today)}
                </SheetDescription>
              </SheetHeader>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                {[
                  { href: "/posicion", label: "Hoja de posición", icon: BookOpen },
                  { href: "/cuentas", label: "Cuentas líquidas", icon: Wallet },
                  { href: "/tarjetas", label: "Tarjetas bimoneda", icon: CardIcon },
                  { href: "/configuracion", label: "Configuración", icon: Settings },
                  { href: "/auditoria", label: "Bitácora auditoría", icon: ShieldCheck },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border border-border p-3.5 text-sm font-medium min-h-12 transition-colors",
                        pathname === item.href
                          ? "border-primary bg-accent text-accent-foreground"
                          : "bg-card hover:bg-muted"
                      )}
                    >
                      <Icon className="h-4 w-4 text-primary shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-muted/40 p-3">
                <div>
                  <p className="text-sm font-medium">Tema de apariencia</p>
                  <p className="text-xs text-muted-foreground">Claro, oscuro o seguir el sistema</p>
                </div>
                <ThemeToggle />
              </div>

              <div className="mt-3 flex justify-end">
                <PwaInstallButton className="w-full justify-center gap-2 rounded-xl min-h-11" />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>

      {/* Global Smart Voice Entry Modal */}
      <VoiceEntryModal
        open={voiceOpen}
        onOpenChange={setVoiceOpen}
        accounts={accounts}
        cards={cards}
        categories={categories}
        today={today}
      />
    </div>
  );
}
