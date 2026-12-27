"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeftRight,
  Ban,
  Mic,
  Pencil,
  Plus,
  Receipt,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  correctTransactionAction,
  createAdjustmentAction,
  createCardPaymentAction,
  createExpenseAction,
  createIncomeAction,
  createTransferAction,
  voidTransactionAction,
} from "@/app/actions/moni-actions";
import { ReceiptPhotoPicker } from "@/components/transactions/receipt-photo-picker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Account } from "@/domain/finance/account";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import {
  TRANSACTION_TYPE_LABELS,
  type Transaction,
  type TransactionOrigin,
  type TransactionStatus,
  type TransactionType,
} from "@/domain/finance/transaction";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import { cn, fmtDate, fmtMoney, toDecimalString } from "@/lib/utils";

const manualTxFormSchema = z.object({
  type: z.enum(["GASTO", "INGRESO", "TRANSFERENCIA", "PAGO_TARJETA", "AJUSTE"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida"),
  amountStr: z.string().min(1, "Ingresa un monto"),
  currency: z.enum(["HNL", "USD"]),
  sourceVal: z.string().default("NONE"),
  destVal: z.string().default("NONE"),
  categoryId: z.string().default("NONE"),
  adjustmentDirection: z.enum(["INCREASE", "DECREASE"]).default("DECREASE"),
  description: z.string().trim().min(1, "La descripción es obligatoria"),
});

type ManualTxFormValues = z.infer<typeof manualTxFormSchema>;

interface TransactionsViewProps {
  readonly transactions: readonly Transaction[];
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly categories: readonly Category[];
  readonly today: string;
}

const PAGE_SIZE = 15;

export function TransactionsView({
  transactions,
  accounts,
  cards,
  categories,
  today,
}: TransactionsViewProps) {
  // Filters
  const [fromFilter, setFromFilter] = React.useState("");
  const [toFilter, setToFilter] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState<string>("ALL");
  const [currencyFilter, setCurrencyFilter] = React.useState<string>("ALL");
  const [originFilter, setOriginFilter] = React.useState<string>("ALL");
  const [statusFilter, setStatusFilter] = React.useState<string>("ALL");
  const [entityFilter, setEntityFilter] = React.useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("ALL");
  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);

  // Modals
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [receiptImage, setReceiptImage] = React.useState<string | null>(null);
  const [viewingReceipt, setViewingReceipt] = React.useState<{
    readonly description: string;
    readonly date: string;
    readonly image: string;
  } | null>(null);
  const [voidTarget, setVoidTarget] = React.useState<Transaction | null>(null);
  const [voidReason, setVoidReason] = React.useState("");
  const [correctTarget, setCorrectTarget] = React.useState<Transaction | null>(null);
  const [corrType, setCorrType] = React.useState<ManualTxFormValues["type"]>("GASTO");
  const [corrDate, setCorrDate] = React.useState("");
  const [corrAmount, setCorrAmount] = React.useState("");
  const [corrCurrency, setCorrCurrency] = React.useState<Currency>("HNL");
  const [corrSrcVal, setCorrSrcVal] = React.useState("NONE");
  const [corrDstVal, setCorrDstVal] = React.useState("NONE");
  const [corrCatId, setCorrCatId] = React.useState("NONE");
  const [corrAdjDir, setCorrAdjDir] = React.useState<"INCREASE" | "DECREASE">("DECREASE");
  const [corrDesc, setCorrDesc] = React.useState("");
  const [corrReceipt, setCorrReceipt] = React.useState<string | null>(null);
  const [corrReason, setCorrReason] = React.useState("");
  const [actionBusy, setActionBusy] = React.useState(false);
  const [formErrors, setFormErrors] = React.useState<string[]>([]);

  const accMap = React.useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const cardMap = React.useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const catMap = React.useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const activeAccounts = React.useMemo(() => accounts.filter((a) => !a.archived), [accounts]);
  const activeCards = React.useMemo(() => cards.filter((c) => !c.archived), [cards]);

  const form = useForm<ManualTxFormValues>({
    resolver: zodResolver(manualTxFormSchema),
    defaultValues: {
      type: "GASTO",
      date: today,
      amountStr: "",
      currency: "HNL",
      sourceVal: activeAccounts[0] ? `ACCOUNT:${activeAccounts[0].id}` : "NONE",
      destVal: "NONE",
      categoryId: categories.find((c) => c.kind === "GASTO")?.id ?? "NONE",
      adjustmentDirection: "DECREASE",
      description: "",
    },
  });

  const watchedType = form.watch("type");
  const formCategories = React.useMemo(
    () =>
      categories.filter((c) =>
        watchedType === "INGRESO" ? c.kind === "INGRESO" : c.kind === "GASTO"
      ),
    [categories, watchedType]
  );

  const corrCategories = React.useMemo(
    () =>
      categories.filter((c) =>
        corrType === "INGRESO" ? c.kind === "INGRESO" : c.kind === "GASTO"
      ),
    [categories, corrType]
  );

  function openCorrectModal(tx: Transaction) {
    setCorrectTarget(tx);
    setCorrType(tx.type === "RETIRO_EFECTIVO" ? "GASTO" : tx.type);
    setCorrDate(tx.date);
    setCorrAmount(toDecimalString(tx.amountCents));
    setCorrCurrency(tx.currency);
    if (tx.sourceAccountId) setCorrSrcVal(`ACCOUNT:${tx.sourceAccountId}`);
    else if (tx.sourceCardId) setCorrSrcVal(`CARD:${tx.sourceCardId}`);
    else setCorrSrcVal("NONE");
    if (tx.destinationAccountId) setCorrDstVal(`ACCOUNT:${tx.destinationAccountId}`);
    else if (tx.destinationCardId) setCorrDstVal(`CARD:${tx.destinationCardId}`);
    else setCorrDstVal("NONE");
    setCorrCatId(tx.categoryId ?? "NONE");
    setCorrAdjDir(tx.adjustmentDirection ?? "DECREASE");
    setCorrDesc(tx.description);
    setCorrReceipt(tx.receiptImage ?? null);
    setCorrReason("");
  }

  // Filtered list
  const filtered = React.useMemo(() => {
    return transactions.filter((tx) => {
      if (fromFilter && tx.date < fromFilter) return false;
      if (toFilter && tx.date > toFilter) return false;
      if (typeFilter !== "ALL" && tx.type !== (typeFilter as TransactionType)) return false;
      if (currencyFilter !== "ALL" && tx.currency !== (currencyFilter as Currency)) return false;
      if (originFilter !== "ALL" && tx.origin !== (originFilter as TransactionOrigin)) return false;
      if (statusFilter !== "ALL" && tx.status !== (statusFilter as TransactionStatus)) return false;
      if (categoryFilter !== "ALL" && tx.categoryId !== categoryFilter) return false;
      if (entityFilter !== "ALL") {
        const [kind, id] = entityFilter.split(":");
        if (kind === "ACCOUNT" && tx.sourceAccountId !== id && tx.destinationAccountId !== id) {
          return false;
        }
        if (kind === "CARD" && tx.sourceCardId !== id && tx.destinationCardId !== id) {
          return false;
        }
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const hit =
          tx.description.toLowerCase().includes(q) ||
          (tx.originalTranscript?.toLowerCase().includes(q) ?? false);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    transactions,
    fromFilter,
    toFilter,
    typeFilter,
    currencyFilter,
    originFilter,
    statusFilter,
    categoryFilter,
    entityFilter,
    search,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  React.useEffect(() => {
    setPage(1);
  }, [
    fromFilter,
    toFilter,
    typeFilter,
    currencyFilter,
    originFilter,
    statusFilter,
    categoryFilter,
    entityFilter,
    search,
  ]);

  const activeFilterCount =
    (fromFilter ? 1 : 0) +
    (toFilter ? 1 : 0) +
    (typeFilter !== "ALL" ? 1 : 0) +
    (currencyFilter !== "ALL" ? 1 : 0) +
    (originFilter !== "ALL" ? 1 : 0) +
    (statusFilter !== "ALL" ? 1 : 0) +
    (entityFilter !== "ALL" ? 1 : 0) +
    (categoryFilter !== "ALL" ? 1 : 0);

  function clearAllFilters() {
    setFromFilter("");
    setToFilter("");
    setTypeFilter("ALL");
    setCurrencyFilter("ALL");
    setOriginFilter("ALL");
    setStatusFilter("ALL");
    setEntityFilter("ALL");
    setCategoryFilter("ALL");
  }

  function describeInstrument(tx: Transaction): string {
    const src =
      (tx.sourceAccountId && accMap.get(tx.sourceAccountId)?.name) ||
      (tx.sourceCardId && `Tarjeta ${cardMap.get(tx.sourceCardId)?.name ?? ""}`);
    const dst =
      (tx.destinationAccountId && accMap.get(tx.destinationAccountId)?.name) ||
      (tx.destinationCardId && `Tarjeta ${cardMap.get(tx.destinationCardId)?.name ?? ""}`);

    if (src && dst) return `${src} → ${dst}`;
    return src || dst || "—";
  }

  async function onSubmitManual(values: ManualTxFormValues) {
    setFormErrors([]);
    const centsRes = decimalStringToCents(values.amountStr);
    if (!centsRes.ok || centsRes.value <= 0) {
      setFormErrors(["Ingresa un monto válido mayor que cero."]);
      return;
    }

    const parseEnt = (val: string) => {
      if (!val || val === "NONE") return null;
      const [kind, ...rest] = val.split(":");
      return { kind, id: rest.join(":") };
    };
    const src = parseEnt(values.sourceVal);
    const dst = parseEnt(values.destVal);

    setActionBusy(true);
    try {
      let res;
      if (values.type === "GASTO") {
        res = await createExpenseAction({
          date: values.date,
          amountCents: centsRes.value,
          currency: values.currency,
          sourceAccountId: src?.kind === "ACCOUNT" ? src.id : null,
          sourceCardId: src?.kind === "CARD" ? src.id : null,
          categoryId: values.categoryId !== "NONE" ? values.categoryId : "",
          description: values.description,
          receiptImage,
        });
      } else if (values.type === "INGRESO") {
        res = await createIncomeAction({
          date: values.date,
          amountCents: centsRes.value,
          currency: values.currency,
          destinationAccountId: dst?.kind === "ACCOUNT" ? dst.id : null,
          destinationCardId: dst?.kind === "CARD" ? dst.id : null,
          categoryId: values.categoryId !== "NONE" ? values.categoryId : "",
          description: values.description,
        });
      } else if (values.type === "TRANSFERENCIA") {
        res = await createTransferAction({
          date: values.date,
          amountCents: centsRes.value,
          sourceAccountId: src?.kind === "ACCOUNT" ? src.id : "",
          destinationAccountId: dst?.kind === "ACCOUNT" ? dst.id : "",
          description: values.description,
        });
      } else if (values.type === "PAGO_TARJETA") {
        res = await createCardPaymentAction({
          date: values.date,
          debtAmountCents: centsRes.value,
          debtCurrency: values.currency,
          sourceAccountId: src?.kind === "ACCOUNT" ? src.id : "",
          destinationCardId: dst?.kind === "CARD" ? dst.id : "",
          description: values.description,
        });
      } else {
        res = await createAdjustmentAction({
          date: values.date,
          amountCents: centsRes.value,
          currency: values.currency,
          accountId: src?.kind === "ACCOUNT" ? src.id : null,
          cardId: src?.kind === "CARD" ? src.id : null,
          adjustmentDirection: values.adjustmentDirection,
          countAdjustmentInReports: false,
          description: values.description,
        });
      }

      if (!res.ok) {
        setFormErrors(res.errors.map((e) => e.message));
        return;
      }

      toast.success("Movimiento registrado");
      form.reset({
        ...form.getValues(),
        amountStr: "",
        description: "",
      });
      setReceiptImage(null);
      setCreateOpen(false);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleVoid(e: React.FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setActionBusy(true);
    try {
      const res = await voidTransactionAction({
        transactionId: voidTarget.id,
        reason: voidReason,
      });
      if (!res.ok) {
        toast.error(res.errors[0]?.message ?? "No se pudo anular");
        return;
      }
      toast.success("Movimiento anulado (conservado en historial y bitácora)");
      setVoidTarget(null);
      setVoidReason("");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCorrect(e: React.FormEvent) {
    e.preventDefault();
    if (!correctTarget) return;
    const centsRes = decimalStringToCents(corrAmount);
    if (!centsRes.ok || centsRes.value <= 0) {
      toast.error("Monto inválido");
      return;
    }

    const parseEnt = (val: string) => {
      if (!val || val === "NONE") return null;
      const [kind, ...rest] = val.split(":");
      return { kind, id: rest.join(":") };
    };
    const src = parseEnt(corrSrcVal);
    const dst = parseEnt(corrDstVal);

    setActionBusy(true);
    try {
      const res = await correctTransactionAction({
        transactionId: correctTarget.id,
        type: corrType,
        date: corrDate,
        amountCents: centsRes.value,
        currency: corrCurrency,
        sourceAccountId: corrType !== "INGRESO" && src?.kind === "ACCOUNT" ? src.id : null,
        sourceCardId:
          (corrType === "GASTO" || corrType === "AJUSTE") && src?.kind === "CARD" ? src.id : null,
        destinationAccountId:
          (corrType === "INGRESO" || corrType === "TRANSFERENCIA") && dst?.kind === "ACCOUNT"
            ? dst.id
            : null,
        destinationCardId:
          corrType === "PAGO_TARJETA" && dst?.kind === "CARD" ? dst.id : null,
        categoryId:
          corrType === "GASTO" || corrType === "INGRESO"
            ? corrCatId !== "NONE"
              ? corrCatId
              : null
            : null,
        adjustmentDirection: corrType === "AJUSTE" ? corrAdjDir : null,
        description: corrDesc,
        receiptImage: corrType === "GASTO" ? corrReceipt : null,
        reason: corrReason.trim() || "Corrección manual",
      });
      if (!res.ok) {
        toast.error(res.errors[0]?.message ?? "No se pudo corregir");
        return;
      }
      toast.success("Movimiento actualizado");
      setCorrectTarget(null);
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ArrowLeftRight className="h-6 w-6 text-primary shrink-0" />
            <span className="truncate">Movimientos</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {filtered.length} registros
          </p>
        </div>

        <Button
          size="sm"
          onClick={() => {
            setFormErrors([]);
            setReceiptImage(null);
            setCreateOpen(true);
          }}
          className="gap-1.5 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Registrar movimiento
        </Button>
      </div>

      {/* Compact Search + Filters Modal Trigger */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
          <Input
            placeholder="Buscar descripción o dictado..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Button
          type="button"
          variant={activeFilterCount > 0 ? "default" : "outline"}
          onClick={() => setFiltersOpen(true)}
          className="gap-2"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>Filtros</span>
          {activeFilterCount > 0 && (
            <Badge
              variant="secondary"
              className="h-5 min-w-5 justify-center px-1.5 text-[10px]"
            >
              {activeFilterCount}
            </Badge>
          )}
        </Button>

        {activeFilterCount > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clearAllFilters}
            className="gap-1 text-xs text-muted-foreground"
          >
            <X className="h-3.5 w-3.5" />
            Limpiar
          </Button>
        )}
      </div>

      {/* Mobile Compact Cards */}
      <div className="space-y-2.5 md:hidden">
        {paged.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              No se encontraron movimientos con esos filtros.
            </CardContent>
          </Card>
        ) : (
          paged.map((tx) => (
            <Card
              key={tx.id}
              className={cn(tx.status === "ANULADO" && "opacity-60 border-dashed")}
            >
              <CardContent className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={cn("font-semibold text-sm truncate", tx.status === "ANULADO" && "line-through")}>
                      {tx.description}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {fmtDate(tx.date)} · {describeInstrument(tx)}
                    </p>
                  </div>
                  <p
                    className={cn(
                      "font-bold text-sm tabular-nums shrink-0",
                      tx.status === "ANULADO"
                        ? "text-muted-foreground line-through"
                        : tx.type === "INGRESO"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : tx.type === "GASTO"
                            ? "text-destructive"
                            : "text-foreground"
                    )}
                  >
                    {tx.type === "INGRESO" ? "+" : tx.type === "GASTO" ? "-" : ""}
                    {fmtMoney(tx.amountCents, tx.currency)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="text-[10px]">
                      {TRANSACTION_TYPE_LABELS[tx.type]}
                    </Badge>
                    {tx.categoryId && (
                      <Badge variant="secondary" className="text-[10px]">
                        {catMap.get(tx.categoryId)?.name}
                      </Badge>
                    )}
                    {tx.origin === "VOZ" && (
                      <Badge variant="info" className="text-[10px] gap-1">
                        <Mic className="h-2.5 w-2.5" />
                        Voz
                      </Badge>
                    )}
                    {tx.status === "ANULADO" && (
                      <Badge variant="destructive" className="text-[10px]">
                        Anulado
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {tx.receiptImage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 px-2 text-primary"
                        aria-label="Ver foto de factura"
                        onClick={() =>
                          setViewingReceipt({
                            description: tx.description,
                            date: tx.date,
                            image: tx.receiptImage!,
                          })
                        }
                      >
                        <Receipt className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {tx.status === "ACTIVO" && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2"
                          onClick={() => openCorrectModal(tx)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 px-2 text-destructive"
                          onClick={() => {
                            setVoidTarget(tx);
                            setVoidReason("");
                          }}
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* Desktop Full Table */}
      <Card className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Cuenta / Tarjeta</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Origen</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No se encontraron movimientos con los filtros seleccionados.
                </TableCell>
              </TableRow>
            ) : (
              paged.map((tx) => (
                <TableRow key={tx.id} className={cn(tx.status === "ANULADO" && "opacity-55")}>
                  <TableCell className="whitespace-nowrap tabular-nums text-xs">
                    {fmtDate(tx.date)}
                  </TableCell>
                  <TableCell>
                    <p className={cn("font-medium", tx.status === "ANULADO" && "line-through")}>
                      {tx.description}
                    </p>
                    {tx.originalTranscript && (
                      <p className="text-[11px] text-muted-foreground italic truncate max-w-xs">
                        “{tx.originalTranscript}”
                      </p>
                    )}
                    {tx.status === "ANULADO" && tx.voidReason && (
                      <p className="text-[11px] text-destructive">Anulado: {tx.voidReason}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        tx.type === "INGRESO"
                          ? "positive"
                          : tx.type === "GASTO"
                            ? "destructive"
                            : "secondary"
                      }
                      className="text-[11px]"
                    >
                      {TRANSACTION_TYPE_LABELS[tx.type]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">{describeInstrument(tx)}</TableCell>
                  <TableCell className="text-xs">
                    {tx.categoryId ? catMap.get(tx.categoryId)?.name ?? "—" : "—"}
                  </TableCell>
                  <TableCell>
                    {tx.origin === "VOZ" ? (
                      <Badge variant="info" className="text-[10px] gap-1">
                        <Mic className="h-2.5 w-2.5" />
                        Voz
                      </Badge>
                    ) : tx.origin === "PROYECTADO_CONFIRMADO" ? (
                      <Badge variant="outline" className="text-[10px]">
                        Proyectado
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Manual</span>
                    )}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-right font-semibold tabular-nums whitespace-nowrap",
                      tx.status === "ANULADO"
                        ? "line-through text-muted-foreground"
                        : tx.type === "INGRESO"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : tx.type === "GASTO"
                            ? "text-destructive"
                            : "text-foreground"
                    )}
                  >
                    {tx.type === "INGRESO" ? "+" : tx.type === "GASTO" ? "-" : ""}
                    {fmtMoney(tx.amountCents, tx.currency)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {tx.receiptImage && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-primary"
                          aria-label="Ver foto de factura"
                          onClick={() =>
                            setViewingReceipt({
                              description: tx.description,
                              date: tx.date,
                              image: tx.receiptImage!,
                            })
                          }
                        >
                          <Receipt className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {tx.status === "ACTIVO" ? (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8"
                            aria-label="Corregir movimiento"
                            onClick={() => openCorrectModal(tx)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                            aria-label="Anular movimiento"
                            onClick={() => {
                              setVoidTarget(tx);
                              setVoidReason("");
                            }}
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <Badge variant="destructive" className="text-[10px]">
                          Anulado
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Página {page} de {totalPages} ({filtered.length} registros)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </Button>
          </div>
        </div>
      )}

      {/* Filters Modal */}
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Filtros</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="f-from" className="text-xs">Desde</Label>
                <Input
                  id="f-from"
                  type="date"
                  value={fromFilter}
                  onChange={(e) => setFromFilter(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="f-to" className="text-xs">Hasta</Label>
                <Input
                  id="f-to"
                  type="date"
                  value={toFilter}
                  onChange={(e) => setToFilter(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo</Label>
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todos los tipos</SelectItem>
                    <SelectItem value="GASTO">Gasto</SelectItem>
                    <SelectItem value="INGRESO">Ingreso</SelectItem>
                    <SelectItem value="PAGO_TARJETA">Pago de tarjeta</SelectItem>
                    <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                    <SelectItem value="AJUSTE">Ajuste</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Cuenta o tarjeta</Label>
                <Select value={entityFilter} onValueChange={setEntityFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Cuenta / Tarjeta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todas</SelectItem>
                    {accounts.map((a) => (
                      <SelectItem key={a.id} value={`ACCOUNT:${a.id}`}>
                        Cuenta: {a.name}
                      </SelectItem>
                    ))}
                    {cards.map((c) => (
                      <SelectItem key={c.id} value={`CARD:${c.id}`}>
                        Tarjeta: {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Categoría</Label>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todas</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Moneda</Label>
                <Select value={currencyFilter} onValueChange={setCurrencyFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Moneda" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">HNL y USD</SelectItem>
                    <SelectItem value="HNL">Solo HNL (L)</SelectItem>
                    <SelectItem value="USD">Solo USD ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Origen</Label>
                <Select value={originFilter} onValueChange={setOriginFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Origen" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Todos</SelectItem>
                    <SelectItem value="MANUAL">Manual</SelectItem>
                    <SelectItem value="VOZ">Voz</SelectItem>
                    <SelectItem value="PROYECTADO_CONFIRMADO">Proyectado confirmado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Estado</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Activos y anulados</SelectItem>
                    <SelectItem value="ACTIVO">Solo activos</SelectItem>
                    <SelectItem value="ANULADO">Solo anulados</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={clearAllFilters}>
              Limpiar filtros
            </Button>
            <Button type="button" onClick={() => setFiltersOpen(false)}>
              Aplicar ({filtered.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt Photo Viewer Modal */}
      <Dialog open={viewingReceipt !== null} onOpenChange={(o) => !o && setViewingReceipt(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{viewingReceipt?.description ?? "Factura"}</DialogTitle>
            {viewingReceipt && (
              <DialogDescription>{fmtDate(viewingReceipt.date)}</DialogDescription>
            )}
          </DialogHeader>
          {viewingReceipt && (
            <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={viewingReceipt.image}
                alt={`Factura: ${viewingReceipt.description}`}
                className="max-h-[70vh] w-full object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Create Dialog (react-hook-form + Zod) */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Registrar movimiento</DialogTitle>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmitManual)} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-type">Tipo</Label>
                <Select
                  value={watchedType}
                  onValueChange={(v) =>
                    form.setValue("type", v as ManualTxFormValues["type"])
                  }
                >
                  <SelectTrigger id="m-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GASTO">Gasto</SelectItem>
                    <SelectItem value="INGRESO">Ingreso</SelectItem>
                    <SelectItem value="PAGO_TARJETA">Pago de tarjeta</SelectItem>
                    <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                    <SelectItem value="AJUSTE">Ajuste</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-date">Fecha</Label>
                <Input id="m-date" type="date" {...form.register("date")} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-amount">Monto</Label>
                <Input
                  id="m-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  className="text-right tabular-nums"
                  {...form.register("amountStr")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-curr">Moneda</Label>
                <Select
                  value={form.watch("currency")}
                  onValueChange={(v) => form.setValue("currency", v as Currency)}
                >
                  <SelectTrigger id="m-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HNL">Lempiras (L)</SelectItem>
                    <SelectItem value="USD">Dólares ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {watchedType !== "INGRESO" && (
                <div className="space-y-1.5">
                  <Label htmlFor="m-src">
                    {watchedType === "GASTO"
                      ? "Cuenta o tarjeta"
                      : watchedType === "AJUSTE"
                        ? "Cuenta o tarjeta a ajustar"
                        : "Cuenta origen"}
                  </Label>
                  <Select
                    value={form.watch("sourceVal")}
                    onValueChange={(v) => form.setValue("sourceVal", v)}
                  >
                    <SelectTrigger id="m-src">
                      <SelectValue placeholder="Selecciona..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {activeAccounts.map((a) => (
                        <SelectItem key={a.id} value={`ACCOUNT:${a.id}`}>
                          Cuenta: {a.name} ({a.currency})
                        </SelectItem>
                      ))}
                      {(watchedType === "GASTO" || watchedType === "AJUSTE") &&
                        activeCards.map((c) => (
                          <SelectItem key={c.id} value={`CARD:${c.id}`}>
                            Tarjeta: {c.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(watchedType === "INGRESO" ||
                watchedType === "TRANSFERENCIA" ||
                watchedType === "PAGO_TARJETA") && (
                <div className="space-y-1.5">
                  <Label htmlFor="m-dst">
                    {watchedType === "PAGO_TARJETA" ? "Tarjeta destino" : "Cuenta destino"}
                  </Label>
                  <Select
                    value={form.watch("destVal")}
                    onValueChange={(v) => form.setValue("destVal", v)}
                  >
                    <SelectTrigger id="m-dst">
                      <SelectValue placeholder="Selecciona..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {watchedType !== "PAGO_TARJETA" &&
                        activeAccounts.map((a) => (
                          <SelectItem key={a.id} value={`ACCOUNT:${a.id}`}>
                            Cuenta: {a.name} ({a.currency})
                          </SelectItem>
                        ))}
                      {watchedType === "PAGO_TARJETA" &&
                        activeCards.map((c) => (
                          <SelectItem key={c.id} value={`CARD:${c.id}`}>
                            Tarjeta: {c.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(watchedType === "GASTO" || watchedType === "INGRESO") && (
                <div className="space-y-1.5">
                  <Label htmlFor="m-cat">Categoría</Label>
                  <Select
                    value={form.watch("categoryId")}
                    onValueChange={(v) => form.setValue("categoryId", v)}
                  >
                    <SelectTrigger id="m-cat">
                      <SelectValue placeholder="Selecciona..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {formCategories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {watchedType === "AJUSTE" && (
                <div className="space-y-1.5">
                  <Label htmlFor="m-dir">Dirección del ajuste</Label>
                  <Select
                    value={form.watch("adjustmentDirection")}
                    onValueChange={(v) =>
                      form.setValue("adjustmentDirection", v as "INCREASE" | "DECREASE")
                    }
                  >
                    <SelectTrigger id="m-dir">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INCREASE">Sumar (+)</SelectItem>
                      <SelectItem value="DECREASE">Restar (−)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="m-desc">Descripción</Label>
              <Input
                id="m-desc"
                placeholder="Ej. Gasolina, supermercado, quincena..."
                {...form.register("description")}
              />
            </div>

            {watchedType === "GASTO" && (
              <ReceiptPhotoPicker value={receiptImage} onChange={setReceiptImage} />
            )}

            {formErrors.length > 0 && (
              <Alert variant="destructive">
                <AlertDescription>
                  <ul className="list-disc pl-4 text-xs space-y-0.5">
                    {formErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={actionBusy}>
                {actionBusy ? "Guardando..." : "Guardar movimiento"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Void Dialog */}
      <Dialog open={voidTarget !== null} onOpenChange={(o) => !o && setVoidTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Anular movimiento</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleVoid} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="void-reason">Motivo de anulación</Label>
              <Input
                id="void-reason"
                placeholder="Ej. Movimiento duplicado"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setVoidTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={actionBusy}>
                Confirmar anulación
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Correct Dialog — full editable fields matching Create */}
      <Dialog open={correctTarget !== null} onOpenChange={(o) => !o && setCorrectTarget(null)}>
        <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Corregir movimiento</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCorrect} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="corr-type">Tipo</Label>
                <Select
                  value={corrType}
                  onValueChange={(v) => setCorrType(v as ManualTxFormValues["type"])}
                >
                  <SelectTrigger id="corr-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GASTO">Gasto</SelectItem>
                    <SelectItem value="INGRESO">Ingreso</SelectItem>
                    <SelectItem value="PAGO_TARJETA">Pago de tarjeta</SelectItem>
                    <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                    <SelectItem value="AJUSTE">Ajuste</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="corr-date">Fecha</Label>
                <Input
                  id="corr-date"
                  type="date"
                  value={corrDate}
                  onChange={(e) => setCorrDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="corr-amt">Monto</Label>
                <Input
                  id="corr-amt"
                  inputMode="decimal"
                  className="text-right tabular-nums"
                  value={corrAmount}
                  onChange={(e) => setCorrAmount(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="corr-curr">Moneda</Label>
                <Select
                  value={corrCurrency}
                  onValueChange={(v) => setCorrCurrency(v as Currency)}
                >
                  <SelectTrigger id="corr-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HNL">Lempiras (L.)</SelectItem>
                    <SelectItem value="USD">Dólares ($)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {corrType !== "INGRESO" && (
                <div className="space-y-1.5">
                  <Label htmlFor="corr-src">
                    {corrType === "GASTO"
                      ? "Cuenta o tarjeta"
                      : corrType === "AJUSTE"
                        ? "Cuenta o tarjeta a ajustar"
                        : "Cuenta origen"}
                  </Label>
                  <Select value={corrSrcVal} onValueChange={setCorrSrcVal}>
                    <SelectTrigger id="corr-src">
                      <SelectValue placeholder="Selecciona..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {activeAccounts.map((a) => (
                        <SelectItem key={a.id} value={`ACCOUNT:${a.id}`}>
                          Cuenta: {a.name} ({a.currency})
                        </SelectItem>
                      ))}
                      {(corrType === "GASTO" || corrType === "AJUSTE") &&
                        activeCards.map((c) => (
                          <SelectItem key={c.id} value={`CARD:${c.id}`}>
                            Tarjeta: {c.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(corrType === "INGRESO" ||
                corrType === "TRANSFERENCIA" ||
                corrType === "PAGO_TARJETA") && (
                <div className="space-y-1.5">
                  <Label htmlFor="corr-dst">
                    {corrType === "PAGO_TARJETA" ? "Tarjeta destino" : "Cuenta destino"}
                  </Label>
                  <Select value={corrDstVal} onValueChange={setCorrDstVal}>
                    <SelectTrigger id="corr-dst">
                      <SelectValue placeholder="Selecciona..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {corrType !== "PAGO_TARJETA" &&
                        activeAccounts.map((a) => (
                          <SelectItem key={a.id} value={`ACCOUNT:${a.id}`}>
                            Cuenta: {a.name} ({a.currency})
                          </SelectItem>
                        ))}
                      {corrType === "PAGO_TARJETA" &&
                        activeCards.map((c) => (
                          <SelectItem key={c.id} value={`CARD:${c.id}`}>
                            Tarjeta: {c.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {(corrType === "GASTO" || corrType === "INGRESO") && (
                <div className="space-y-1.5">
                  <Label htmlFor="corr-cat">Categoría</Label>
                  <Select value={corrCatId} onValueChange={setCorrCatId}>
                    <SelectTrigger id="corr-cat">
                      <SelectValue placeholder="Selecciona..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {corrCategories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {corrType === "AJUSTE" && (
                <div className="space-y-1.5">
                  <Label htmlFor="corr-dir">Dirección del ajuste</Label>
                  <Select
                    value={corrAdjDir}
                    onValueChange={(v) => setCorrAdjDir(v as "INCREASE" | "DECREASE")}
                  >
                    <SelectTrigger id="corr-dir">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="INCREASE">Sumar (+)</SelectItem>
                      <SelectItem value="DECREASE">Restar (−)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="corr-desc">Descripción</Label>
              <Input
                id="corr-desc"
                value={corrDesc}
                onChange={(e) => setCorrDesc(e.target.value)}
                required
              />
            </div>

            {corrType === "GASTO" && (
              <ReceiptPhotoPicker value={corrReceipt} onChange={setCorrReceipt} />
            )}

            <div className="space-y-1.5">
              <Label htmlFor="corr-reason">Motivo (opcional)</Label>
              <Input
                id="corr-reason"
                placeholder="Ej. Ajuste según factura"
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCorrectTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={actionBusy}>
                Guardar corrección
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
