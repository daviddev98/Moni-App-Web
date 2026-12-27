"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Bell,
  Calendar,
  CreditCard as CardIcon,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { archiveCardAction } from "@/app/actions/moni-actions";
import { CardFinancingsSection } from "@/components/cards/card-financings-section";
import { CardFormDialog } from "@/components/cards/card-form-dialog";
import { CardReminderBadge } from "@/components/cards/card-reminder-badge";
import type { CardOverviewItem } from "@/components/cards/cards-view";
import { CreditCardSvg } from "@/components/cards/credit-card-svg";
import { PayCardDialog } from "@/components/cards/pay-card-dialog";
import { DepthCardCarousel } from "@/components/shared/depth-card-carousel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CARD_STYLE_LABELS, type Account } from "@/domain/finance/account";
import {
  calculateCardLimitImpact,
  type CardFinancing,
} from "@/domain/finance/card-financing";
import type { CardReminderEvaluation, GlobalReminderConfig } from "@/domain/finance/card-reminders";
import type { CreditCard } from "@/domain/finance/credit-card";
import { TRANSACTION_TYPE_LABELS, type Transaction } from "@/domain/finance/transaction";
import { convertUsdToHnlCents } from "@/domain/shared/exchange-rate";
import { cn, fmtDate, fmtMoney } from "@/lib/utils";

interface CardDetailViewProps {
  readonly card: CreditCard;
  readonly debtHnlCents: number;
  readonly debtUsdCents: number;
  readonly consolidatedDebtHnlCents: number;
  readonly evaluation: CardReminderEvaluation;
  readonly accounts: readonly Account[];
  readonly allActiveCards: readonly CreditCard[];
  readonly transactions: readonly Transaction[];
  readonly financings: readonly CardFinancing[];
  readonly globalReminders: GlobalReminderConfig;
  readonly today: string;
  readonly exchangeRateScaled: number;
  readonly carouselCards: readonly CardOverviewItem[];
  readonly currentIndex: number;
}

export function CardDetailView({
  card,
  debtHnlCents,
  debtUsdCents,
  consolidatedDebtHnlCents: _consolidatedDebtHnlCents,
  evaluation,
  accounts,
  allActiveCards,
  transactions,
  financings,
  globalReminders,
  today,
  exchangeRateScaled,
  carouselCards,
  currentIndex,
}: CardDetailViewProps) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [payOpen, setPayOpen] = React.useState(false);

  const usdConv = convertUsdToHnlCents(debtUsdCents, exchangeRateScaled);
  const limitImpact = React.useMemo(
    () =>
      calculateCardLimitImpact({
        creditLimitHnlCents: card.creditLimitHnlCents,
        creditLimitUsdCents: card.creditLimitUsdCents,
        debtHnlCents,
        debtUsdCents,
        financings,
      }),
    [card.creditLimitHnlCents, card.creditLimitUsdCents, debtHnlCents, debtUsdCents, financings]
  );
  const hnlTxs = React.useMemo(
    () => transactions.filter((t) => t.currency === "HNL"),
    [transactions]
  );
  const usdTxs = React.useMemo(
    () => transactions.filter((t) => t.currency === "USD"),
    [transactions]
  );

  async function handleArchive() {
    const res = await archiveCardAction(card.id);
    if (!res.ok) {
      toast.error(res.errors[0]?.message ?? "No se pudo archivar");
      return;
    }
    toast.success(`Tarjeta "${card.name}" archivada`);
    router.push("/cuentas?tab=tarjetas");
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Button asChild variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-xl">
            <Link href="/cuentas?tab=tarjetas" aria-label="Volver a Cuentas y tarjetas">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight truncate">{card.name}</h1>
              {card.archived && <Badge variant="destructive">Archivada</Badge>}
            </div>
            <p className="text-xs text-muted-foreground">{card.bank}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setPayOpen(true)} className="gap-1.5">
            <CardIcon className="h-4 w-4" />
            Pagar tarjeta
          </Button>
          <Button variant="outline" onClick={() => setEditOpen(true)} className="gap-1.5">
            <Pencil className="h-4 w-4" />
            Editar
          </Button>
          {!card.archived && (
            <Button
              variant="ghost"
              onClick={() => void handleArchive()}
              className="gap-1.5 text-muted-foreground hover:text-destructive"
            >
              <Archive className="h-4 w-4" />
              Archivar
            </Button>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Depth Carousel SVG Cards + Dual Currency + Cycle Info */}
        <div className="space-y-4 lg:col-span-5 xl:col-span-4">
          <DepthCardCarousel
            currentIndex={currentIndex}
            items={carouselCards.map((item) => ({
              id: item.card.id,
              href: `/tarjetas/${item.card.id}`,
              label: item.card.name,
              render: () => (
                <CreditCardSvg
                  card={item.card}
                  debtHnlCents={item.debtHnlCents}
                  debtUsdCents={item.debtUsdCents}
                  consolidatedDebtHnlCents={item.consolidatedDebtHnlCents}
                  evaluation={item.evaluation}
                />
              ),
            }))}
          />

          <div className="grid grid-cols-2 gap-3">
            <Card>
              <CardContent className="p-3.5">
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground block">
                  Saldo en L
                </span>
                <p
                  className={cn(
                    "mt-1 text-base font-bold tabular-nums text-right",
                    debtHnlCents < 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : debtHnlCents > 0
                        ? "text-destructive"
                        : "text-foreground"
                  )}
                >
                  {debtHnlCents < 0
                    ? `A favor ${fmtMoney(Math.abs(debtHnlCents), "HNL")}`
                    : fmtMoney(debtHnlCents, "HNL")}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3.5">
                <span className="text-[11px] uppercase tracking-wide text-muted-foreground block">
                  Saldo en $
                </span>
                <p
                  className={cn(
                    "mt-1 text-base font-bold tabular-nums text-right",
                    debtUsdCents < 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : debtUsdCents > 0
                        ? "text-destructive"
                        : "text-foreground"
                  )}
                >
                  {debtUsdCents < 0
                    ? `A favor ${fmtMoney(Math.abs(debtUsdCents), "USD")}`
                    : fmtMoney(debtUsdCents, "USD")}
                </p>
                {usdConv.ok && debtUsdCents !== 0 && (
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    ≈ {fmtMoney(usdConv.value, "HNL")}
                  </span>
                )}
              </CardContent>
            </Card>
          </div>

          {(card.creditLimitHnlCents !== null || card.creditLimitUsdCents !== null) && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Límite disponible</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {card.creditLimitHnlCents !== null && limitImpact.availableLimitHnlCents !== null && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Disponible L</span>
                      <span className="font-bold text-sm tabular-nums text-emerald-600 dark:text-emerald-400">
                        {fmtMoney(limitImpact.availableLimitHnlCents, "HNL")}
                      </span>
                    </div>
                    <Progress
                      value={
                        card.creditLimitHnlCents > 0
                          ? Math.min(
                              100,
                              Math.round(
                                ((card.creditLimitHnlCents - limitImpact.availableLimitHnlCents) /
                                  card.creditLimitHnlCents) *
                                  100
                              )
                            )
                          : 0
                      }
                      className="h-2"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground tabular-nums">
                      <span>Límite: {fmtMoney(card.creditLimitHnlCents, "HNL")}</span>
                      {limitImpact.intraBlockedHnlCents > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          Intra: −{fmtMoney(limitImpact.intraBlockedHnlCents, "HNL")}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {card.creditLimitUsdCents !== null && limitImpact.availableLimitUsdCents !== null && (
                  <div className="space-y-1.5 pt-2 border-t border-border">
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">Disponible $</span>
                      <span className="font-bold text-sm tabular-nums text-emerald-600 dark:text-emerald-400">
                        {fmtMoney(limitImpact.availableLimitUsdCents, "USD")}
                      </span>
                    </div>
                    <Progress
                      value={
                        card.creditLimitUsdCents > 0
                          ? Math.min(
                              100,
                              Math.round(
                                ((card.creditLimitUsdCents - limitImpact.availableLimitUsdCents) /
                                  card.creditLimitUsdCents) *
                                  100
                              )
                            )
                          : 0
                      }
                      className="h-2"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground tabular-nums">
                      <span>Límite: {fmtMoney(card.creditLimitUsdCents, "USD")}</span>
                      {limitImpact.intraBlockedUsdCents > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          Intra: −{fmtMoney(limitImpact.intraBlockedUsdCents, "USD")}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Detalles de la tarjeta</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {card.description && (
                <p className="text-muted-foreground leading-relaxed">{card.description}</p>
              )}

              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Estado</span>
                <CardReminderBadge
                  status={evaluation.status}
                  daysRemaining={evaluation.events[0]?.daysRemaining ?? evaluation.daysUntilNextPayment}
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-primary" />
                  Próximo corte
                </span>
                <span className="font-medium">
                  {fmtDate(evaluation.nextStatementDate)}
                  {card.statementDay ? ` (día ${card.statementDay})` : ""}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5 text-primary" />
                  Próximo límite de pago
                </span>
                <span className="font-medium">
                  {fmtDate(evaluation.nextPaymentDueDate)}
                  {card.paymentDueDay ? ` (día ${card.paymentDueDay})` : ""}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Diseño</span>
                <span className="font-medium">
                  {CARD_STYLE_LABELS[card.cardStyle ?? "GLASS_DARK"]}
                </span>
              </div>

              {card.aliases.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-border">
                  <span className="text-muted-foreground block">Alias de voz</span>
                  <div className="flex flex-wrap gap-1">
                    {card.aliases.map((al) => (
                      <Badge key={al} variant="outline" className="text-[10px] font-normal">
                        “{al}”
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Financings + Dual-Currency Movements */}
        <div className="space-y-5 lg:col-span-7 xl:col-span-8">
          <CardFinancingsSection cardId={card.id} financings={financings} today={today} />

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Movimientos</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="hnl" className="space-y-3">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="hnl">Lempiras ({hnlTxs.length})</TabsTrigger>
                  <TabsTrigger value="usd">Dólares ({usdTxs.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="hnl" className="space-y-2.5">
                  {hnlTxs.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-8 text-center">
                      Sin movimientos en Lempiras.
                    </p>
                  ) : (
                    hnlTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className={cn(
                          "rounded-xl border border-border p-3.5 flex items-center justify-between gap-3",
                          tx.status === "ANULADO" && "opacity-50 line-through"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {fmtDate(tx.date)} · {TRANSACTION_TYPE_LABELS[tx.type]}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "font-bold text-sm tabular-nums shrink-0",
                            tx.type === "PAGO_TARJETA"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive"
                          )}
                        >
                          {tx.type === "PAGO_TARJETA" ? "-" : "+"}
                          {fmtMoney(tx.amountCents, "HNL")}
                        </span>
                      </div>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="usd" className="space-y-2.5">
                  {usdTxs.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-8 text-center">
                      Sin movimientos en Dólares.
                    </p>
                  ) : (
                    usdTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className={cn(
                          "rounded-xl border border-border p-3.5 flex items-center justify-between gap-3",
                          tx.status === "ANULADO" && "opacity-50 line-through"
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {fmtDate(tx.date)} · {TRANSACTION_TYPE_LABELS[tx.type]}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "font-bold text-sm tabular-nums shrink-0",
                            tx.type === "PAGO_TARJETA"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-destructive"
                          )}
                        >
                          {tx.type === "PAGO_TARJETA" ? "-" : "+"}
                          {fmtMoney(tx.amountCents, "USD")}
                        </span>
                      </div>
                    ))
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>

      <CardFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editing={card}
        globalReminders={globalReminders}
        today={today}
        exchangeRateScaled={exchangeRateScaled}
        previewDebtHnlCents={debtHnlCents}
        previewDebtUsdCents={debtUsdCents}
      />

      <PayCardDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        accounts={accounts}
        cards={allActiveCards}
        defaultCardId={card.id}
        defaultCurrency={debtHnlCents === 0 && debtUsdCents > 0 ? "USD" : "HNL"}
        defaultAmountCents={
          debtHnlCents > 0 ? debtHnlCents : debtUsdCents > 0 ? debtUsdCents : null
        }
        today={today}
        currentExchangeRateScaled={exchangeRateScaled}
      />
    </div>
  );
}
