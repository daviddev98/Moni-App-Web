import type { AuditLogEntry } from "@/application/ports/audit-log";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "@/application/ports/repositories";
import { deduplicateAliases, type Account } from "@/domain/finance/account";
import type { CardFinancing } from "@/domain/finance/card-financing";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import type { PlannedMovement } from "@/domain/finance/projection";
import type { SavingsGoal } from "@/domain/finance/savings-goal";
import type { Transaction } from "@/domain/finance/transaction";
import { addDays, parseCalendarDate, type CalendarDate } from "@/domain/shared/dates";
import type { ExchangeRateRecord } from "@/domain/shared/exchange-rate";
import { computeAuditHash, GENESIS_HASH } from "@/infrastructure/audit/audit-chain";

export interface DemoSeedDataset {
  readonly settings: AppSettings;
  readonly exchangeRates: readonly ExchangeRateRecord[];
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly categories: readonly Category[];
  readonly transactions: readonly Transaction[];
  readonly planned: readonly PlannedMovement[];
  readonly savingsGoals: readonly SavingsGoal[];
  readonly cardFinancings: readonly CardFinancing[];
  readonly auditEntries: readonly AuditLogEntry[];
}

function dayOf(dateStr: CalendarDate): number {
  const p = parseCalendarDate(dateStr);
  return p.ok ? p.value.day : 15;
}

export function buildHondurasDemoSeedData(today: CalendarDate): DemoSeedDataset {
  const baseStart = addDays(today, -95);

  const exchangeRates: ExchangeRateRecord[] = [
    { id: "fx-1", rateScaled: 251500, effectiveDate: addDays(today, -95), source: "MANUAL" },
    { id: "fx-2", rateScaled: 253200, effectiveDate: addDays(today, -45), source: "MANUAL" },
    { id: "fx-3", rateScaled: 254800, effectiveDate: addDays(today, -10), source: "MANUAL" },
  ];

  const accounts: Account[] = [
    {
      id: "acc-bac",
      name: "BAC",
      type: "AHORRO",
      institution: "BAC Credomatic",
      currency: "HNL",
      initialBalanceCents: 1850000,
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#dc2626",
      cardNetwork: "VISA",
      bankLogo: "/banks/bac.png",
      archived: false,
      aliases: deduplicateAliases(["bac", "cuenta bac", "ahorro bac", "la de bac"]),
    },
    {
      id: "acc-atl",
      name: "Atlántida",
      type: "AHORRO",
      institution: "Banco Atlántida",
      currency: "HNL",
      initialBalanceCents: 920000,
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#e11d48",
      cardNetwork: "MASTERCARD",
      bankLogo: "/banks/atlantida.png",
      archived: false,
      aliases: deduplicateAliases(["atl", "atlantida", "atlántida", "cuenta atlantida"]),
    },
    {
      id: "acc-bp",
      name: "Banpaís",
      type: "AHORRO",
      institution: "Banco del País",
      currency: "HNL",
      initialBalanceCents: 1460000,
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#2563eb",
      cardNetwork: "VISA",
      bankLogo: "/banks/banpais.png",
      archived: false,
      aliases: deduplicateAliases(["bp", "banpais", "banpaís", "la de banpaís", "cuenta banpais"]),
    },
    {
      id: "acc-efe",
      name: "Efectivo",
      type: "EFECTIVO",
      institution: null,
      currency: "HNL",
      initialBalanceCents: 420000,
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#059669",
      cardNetwork: null,
      bankLogo: null,
      archived: false,
      aliases: deduplicateAliases(["efe", "efectivo", "cash", "en mano", "billetera"]),
    },
    {
      id: "acc-usd",
      name: "Ahorro USD BAC",
      type: "AHORRO",
      institution: "BAC Credomatic",
      currency: "USD",
      initialBalanceCents: 38000,
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#0ea5e9",
      cardNetwork: "VISA",
      bankLogo: "/banks/bac.png",
      archived: false,
      aliases: deduplicateAliases(["ahorro usd", "cuenta dolares", "bac usd", "dolares bac"]),
    },
  ];

  const bac1Due = dayOf(addDays(today, 3));
  const bac1Stmt = dayOf(addDays(today, -12));
  const bac2Stmt = dayOf(addDays(today, 2));
  const bac2Due = dayOf(addDays(today, 17));
  const fic1Due = dayOf(addDays(today, -3));
  const fic2Due = dayOf(addDays(today, -4));

  const cards: CreditCard[] = [
    {
      id: "card-bac1",
      name: "BAC1",
      bank: "BAC Credomatic",
      description: "Visa Clásica — gastos diarios, supermercado y combustible en lempiras",
      initialDebtHnlCents: 980000,
      initialDebtUsdCents: 9500,
      initialBalanceDate: baseStart,
      statementDay: bac1Stmt,
      paymentDueDay: bac1Due,
      remindersEnabled: true,
      reminderDaysBefore: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 7500000,
      creditLimitUsdCents: 300000,
      cardNetwork: "VISA",
      bankLogo: "/banks/bac.png",
      archived: false,
      aliases: deduplicateAliases(["bac1", "bac uno", "bac 1", "la bac uno", "tarjeta bac1"]),
    },
    {
      id: "card-bac2",
      name: "BAC2",
      bank: "BAC Credomatic",
      description: "Mastercard Gold — suscripciones digitales y compras en línea en dólares",
      initialDebtHnlCents: 310000,
      initialDebtUsdCents: 18500,
      initialBalanceDate: baseStart,
      statementDay: bac2Stmt,
      paymentDueDay: bac2Due,
      remindersEnabled: true,
      reminderDaysBefore: [7, 3, 1],
      reminderForStatement: true,
      reminderForPayment: true,
      creditLimitHnlCents: 5000000,
      creditLimitUsdCents: 250000,
      cardNetwork: "MASTERCARD",
      bankLogo: "/banks/bac.png",
      archived: false,
      aliases: deduplicateAliases(["bac2", "bac dos", "bac 2", "la bac dos", "tarjeta bac2"]),
    },
    {
      id: "card-fic1",
      name: "FIC1",
      bank: "Ficohsa",
      description: "Visa Cashback — compras del hogar y pagos de servicios",
      initialDebtHnlCents: 640000,
      initialDebtUsdCents: 4200,
      initialBalanceDate: baseStart,
      statementDay: 31,
      paymentDueDay: fic1Due,
      remindersEnabled: true,
      reminderDaysBefore: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 6000000,
      creditLimitUsdCents: 200000,
      color: "#0284c7",
      cardStyle: "GLASS_DARK",
      cardNetwork: "VISA",
      bankLogo: "/banks/ficohsa.png",
      archived: false,
      aliases: deduplicateAliases(["fic1", "fic uno", "ficohsa uno", "fic 1", "tarjeta fic1"]),
    },
    {
      id: "card-fic2",
      name: "FIC2",
      bank: "Ficohsa",
      description: "Mastercard Empresarial — respaldo sin saldo pendiente actualmente",
      initialDebtHnlCents: 0,
      initialDebtUsdCents: 0,
      initialBalanceDate: baseStart,
      statementDay: 30,
      paymentDueDay: fic2Due,
      remindersEnabled: true,
      reminderDaysBefore: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 4000000,
      creditLimitUsdCents: 150000,
      color: "#0369a1",
      cardStyle: "METALLIC",
      cardNetwork: "MASTERCARD",
      bankLogo: "/banks/ficohsa.png",
      archived: false,
      aliases: deduplicateAliases(["fic2", "fic dos", "ficohsa dos", "fic 2", "tarjeta fic2"]),
    },
    {
      id: "card-atl",
      name: "ATL",
      bank: "Banco Atlántida",
      description: "Visa Puntos — restaurantes, café y entretenimiento (recordatorios apagados)",
      initialDebtHnlCents: 430000,
      initialDebtUsdCents: 0,
      initialBalanceDate: baseStart,
      statementDay: 14,
      paymentDueDay: 29,
      remindersEnabled: false,
      reminderDaysBefore: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 4500000,
      creditLimitUsdCents: 150000,
      color: "#e11d48",
      cardStyle: "GLASS_DARK",
      cardNetwork: "VISA",
      bankLogo: "/banks/atlantida.png",
      archived: false,
      aliases: deduplicateAliases([
        "atl tarjeta",
        "tarjeta atlantida",
        "la atlántida",
        "atlantida",
        "tarjeta atl",
      ]),
    },
  ];

  const categories: Category[] = [
    { id: "cat-alim", name: "Alimentación", kind: "GASTO", icon: "Utensils", color: "#ea580c", keywords: deduplicateAliases(["panaderia", "verduras", "frutas", "mercado", "pulperia"]) },
    { id: "cat-super", name: "Supermercado", kind: "GASTO", icon: "ShoppingCart", color: "#16a34a", keywords: deduplicateAliases(["super", "súper", "supermercado", "despensa", "la colonia", "paiz", "walmart", "pricesmart"]) },
    { id: "cat-comb", name: "Combustible/Transporte", kind: "GASTO", icon: "Fuel", color: "#f59e0b", keywords: deduplicateAliases(["gasolina", "combustible", "diesel", "taxi", "uber", "indrive", "peaje", "parqueo", "puma", "uno"]) },
    { id: "cat-viv", name: "Vivienda", kind: "GASTO", icon: "Home", color: "#0284c7", keywords: deduplicateAliases(["alquiler", "renta", "hipoteca", "condominio", "mantenimiento"]) },
    { id: "cat-serv", name: "Servicios", kind: "GASTO", icon: "Zap", color: "#0891b2", keywords: deduplicateAliases(["luz", "energia", "enee", "agua", "internet", "claro", "tigo", "telefono", "cable"]) },
    { id: "cat-salud", name: "Salud", kind: "GASTO", icon: "HeartPulse", color: "#e11d48", keywords: deduplicateAliases(["farmacia", "medicina", "doctor", "consulta", "clinica", "kielsa", "laboratorio"]) },
    { id: "cat-edu", name: "Educación", kind: "GASTO", icon: "GraduationCap", color: "#4f46e5", keywords: deduplicateAliases(["curso", "universidad", "colegio", "libro", "libros", "matricula"]) },
    { id: "cat-ent", name: "Entretenimiento/Suscripciones", kind: "GASTO", icon: "Tv", color: "#9333ea", keywords: deduplicateAliases(["spotify", "netflix", "disney", "youtube", "icloud", "cine", "suscripcion", "suscripción", "chatgpt"]) },
    { id: "cat-rest", name: "Restaurantes", kind: "GASTO", icon: "Coffee", color: "#d97706", keywords: deduplicateAliases(["cafe", "café", "almuerzo", "cena", "desayuno", "comida", "restaurante", "baleadas", "espresso"]) },
    { id: "cat-comp", name: "Compras", kind: "GASTO", icon: "ShoppingBag", color: "#db2777", keywords: deduplicateAliases(["ropa", "zapatos", "amazon", "tienda", "regalo", "ferreteria"]) },
    { id: "cat-deud", name: "Deudas/Préstamos", kind: "GASTO", icon: "Landmark", color: "#64748b", keywords: deduplicateAliases(["prestamo", "préstamo", "cuota", "financiamiento"]) },
    { id: "cat-otros", name: "Otros", kind: "GASTO", icon: "Tag", color: "#475569", keywords: deduplicateAliases(["varios", "otro", "miscelaneo"]) },
    { id: "cat-sal", name: "Salario/Quincena", kind: "INGRESO", icon: "Wallet", color: "#10b981", keywords: deduplicateAliases(["salario", "quincena", "sueldo", "planilla", "aguinaldo", "catorceavo"]) },
    { id: "cat-cli", name: "Honorarios/Clientes", kind: "INGRESO", icon: "Briefcase", color: "#0d9488", keywords: deduplicateAliases(["cliente", "honorarios", "consultoria", "factura", "proyecto", "freelance"]) },
    { id: "cat-neg", name: "Negocio", kind: "INGRESO", icon: "Store", color: "#2563eb", keywords: deduplicateAliases(["venta", "ventas", "negocio", "comision"]) },
    { id: "cat-oing", name: "Otros ingresos", kind: "INGRESO", icon: "PlusCircle", color: "#6366f1", keywords: deduplicateAliases(["reembolso", "devolucion", "bono", "premio", "interes"]) },
  ];

  const txBase = {
    sourceAccountId: null,
    sourceCardId: null,
    destinationAccountId: null,
    destinationCardId: null,
    destinationAmountCents: null,
    destinationCurrency: null,
    sourceDebitedCents: null,
    sourceCurrency: null,
    appliedExchangeRateScaled: null,
    categoryId: null,
    origin: "MANUAL" as const,
    originalTranscript: null,
    parserUsed: null,
    confidence: null,
    status: "ACTIVO" as const,
    voidReason: null,
    plannedMovementId: null,
    adjustmentDirection: null,
    countAdjustmentInReports: false,
  };

  const transactions: Transaction[] = [
    { ...txBase, id: "tx-01", date: addDays(today, -72), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena laboral" },
    { ...txBase, id: "tx-02", date: addDays(today, -68), type: "GASTO", amountCents: 850000, currency: "HNL", sourceAccountId: "acc-bp", categoryId: "cat-viv", description: "Alquiler mensual apartamento" },
    { ...txBase, id: "tx-03", date: addDays(today, -65), type: "GASTO", amountCents: 385000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-super", description: "Supermercado La Colonia" },
    { ...txBase, id: "tx-04", date: addDays(today, -62), type: "GASTO", amountCents: 1899, currency: "USD", sourceCardId: "card-bac2", categoryId: "cat-ent", description: "Netflix + Spotify Duo" },
    { ...txBase, id: "tx-05", date: addDays(today, -58), type: "GASTO", amountCents: 125000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comb", description: "Gasolina Puma Boulevar Morazán" },
    { ...txBase, id: "tx-06", date: addDays(today, -56), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena fin de mes" },
    { ...txBase, id: "tx-07", date: addDays(today, -52), type: "PAGO_TARJETA", amountCents: 550000, currency: "HNL", sourceAccountId: "acc-bp", destinationCardId: "card-bac1", sourceDebitedCents: 550000, sourceCurrency: "HNL", destinationAmountCents: 550000, destinationCurrency: "HNL", description: "Pago parcial tarjeta BAC1" },
    { ...txBase, id: "tx-08", date: addDays(today, -48), type: "GASTO", amountCents: 195000, currency: "HNL", sourceCardId: "card-fic1", categoryId: "cat-serv", description: "Internet Claro + Energía ENEE" },
    { ...txBase, id: "tx-09", date: addDays(today, -44), type: "INGRESO", amountCents: 950000, currency: "HNL", destinationAccountId: "acc-bac", categoryId: "cat-cli", description: "Consultoría sitio web cliente local" },
    { ...txBase, id: "tx-10", date: addDays(today, -41), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena laboral" },
    { ...txBase, id: "tx-11", date: addDays(today, -39), type: "GASTO", amountCents: 850000, currency: "HNL", sourceAccountId: "acc-bp", categoryId: "cat-viv", description: "Alquiler mensual apartamento" },
    { ...txBase, id: "tx-12", date: addDays(today, -36), type: "GASTO", amountCents: 412000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-super", description: "Despensa PriceSmart" },
    { ...txBase, id: "tx-13", date: addDays(today, -34), type: "GASTO", amountCents: 110000, currency: "HNL", sourceCardId: "card-atl", categoryId: "cat-rest", description: "Cena familiar restaurante" },
    { ...txBase, id: "tx-14", date: addDays(today, -32), type: "GASTO", amountCents: 2499, currency: "USD", sourceCardId: "card-bac2", categoryId: "cat-ent", description: "Suscripciones cloud y streaming" },
    { ...txBase, id: "tx-15", date: addDays(today, -29), type: "TRANSFERENCIA", amountCents: 400000, currency: "HNL", sourceAccountId: "acc-bp", destinationAccountId: "acc-bac", sourceDebitedCents: 400000, sourceCurrency: "HNL", destinationAmountCents: 400000, destinationCurrency: "HNL", description: "Ahorro mensual a cuenta BAC" },
    { ...txBase, id: "tx-16", date: addDays(today, -26), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena fin de mes" },
    { ...txBase, id: "tx-17", date: addDays(today, -24), type: "PAGO_TARJETA", amountCents: 12000, currency: "USD", sourceAccountId: "acc-bp", destinationCardId: "card-bac2", sourceDebitedCents: 303840, sourceCurrency: "HNL", destinationAmountCents: 12000, destinationCurrency: "USD", appliedExchangeRateScaled: 253200, description: "Pago deuda USD tarjeta BAC2" },
    { ...txBase, id: "tx-18", date: addDays(today, -21), type: "GASTO", amountCents: 145000, currency: "HNL", sourceCardId: "card-fic1", categoryId: "cat-salud", description: "Farmacia Kielsa y vitaminas" },
    { ...txBase, id: "tx-19", date: addDays(today, -15), type: "INGRESO", amountCents: 2200000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Primera quincena del mes" },
    { ...txBase, id: "tx-20", date: addDays(today, -14), type: "GASTO", amountCents: 850000, currency: "HNL", sourceAccountId: "acc-bp", categoryId: "cat-viv", description: "Alquiler apartamento" },
    { ...txBase, id: "tx-21", date: addDays(today, -12), type: "GASTO", amountCents: 365000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-super", description: "Supermercado Paiz" },
    { ...txBase, id: "tx-22", date: addDays(today, -11), type: "GASTO", amountCents: 185000, currency: "HNL", sourceCardId: "card-fic1", categoryId: "cat-serv", description: "Internet Tigo Hogar y celular" },
    { ...txBase, id: "tx-23", date: addDays(today, -10), type: "PAGO_TARJETA", amountCents: 450000, currency: "HNL", sourceAccountId: "acc-bp", destinationCardId: "card-bac1", sourceDebitedCents: 450000, sourceCurrency: "HNL", destinationAmountCents: 450000, destinationCurrency: "HNL", description: "Abono tarjeta BAC1", origin: "VOZ", originalTranscript: "Transferí 4,500 lempiras de Banpaís a la tarjeta BAC1", parserUsed: "DETERMINISTIC", confidence: 0.96 },
    { ...txBase, id: "tx-24", date: addDays(today, -9), type: "INGRESO", amountCents: 1250000, currency: "HNL", destinationAccountId: "acc-bac", categoryId: "cat-cli", description: "Anticipo cliente desarrollo app" },
    { ...txBase, id: "tx-25", date: addDays(today, -8), type: "GASTO", amountCents: 2500, currency: "USD", sourceCardId: "card-bac2", categoryId: "cat-ent", description: "Spotify y herramientas digitales", origin: "VOZ", originalTranscript: "Pagué 25 dólares en Spotify con BAC2", parserUsed: "DETERMINISTIC", confidence: 0.94 },
    { ...txBase, id: "tx-26", date: addDays(today, -6), type: "GASTO", amountCents: 138000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comb", description: "Gasolina tanque lleno", origin: "VOZ", originalTranscript: "Gasté 1,380 lempiras en gasolina con la tarjeta BAC1", parserUsed: "DETERMINISTIC", confidence: 0.97 },
    { ...txBase, id: "tx-27", date: addDays(today, -5), type: "GASTO", amountCents: 98000, currency: "HNL", sourceCardId: "card-atl", categoryId: "cat-rest", description: "Almuerzo con equipo" },
    { ...txBase, id: "tx-28", date: addDays(today, -4), type: "GASTO", amountCents: 48000, currency: "HNL", sourceAccountId: "acc-efe", categoryId: "cat-alim", description: "Frutas, panadería y pulpería" },
    { ...txBase, id: "tx-29", date: addDays(today, -3), type: "GASTO", amountCents: 245000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comp", description: "Regalos de temporada" },
    { ...txBase, id: "tx-30", date: addDays(today, -2), type: "TRANSFERENCIA", amountCents: 200000, currency: "HNL", sourceAccountId: "acc-bp", destinationAccountId: "acc-efe", sourceDebitedCents: 200000, sourceCurrency: "HNL", destinationAmountCents: 200000, destinationCurrency: "HNL", description: "Retiro efectivo para gastos semana" },
    { ...txBase, id: "tx-31", date: addDays(today, -1), type: "GASTO", amountCents: 18500, currency: "HNL", sourceAccountId: "acc-efe", categoryId: "cat-rest", description: "Café y baleadas", origin: "VOZ", originalTranscript: "Gasté 185 en café en efectivo ayer", parserUsed: "DETERMINISTIC", confidence: 0.91 },
    { ...txBase, id: "tx-32", date: addDays(today, -2), type: "GASTO", amountCents: 500000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comp", description: "Cargo duplicado de prueba", status: "ANULADO", voidReason: "Se registró dos veces por error" },
  ];

  const planned: PlannedMovement[] = [
    {
      id: "pm-quincena",
      expectedDate: addDays(today, 4),
      type: "INGRESO",
      amountCents: 2200000,
      currency: "HNL",
      sourceAccountId: null,
      sourceCardId: null,
      destinationAccountId: "acc-bp",
      destinationCardId: null,
      categoryId: "cat-sal",
      description: "Quincena fin de mes (incluida en disponible)",
      includeInAvailable: true,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
      confirmedTransactionId: null,
    },
    {
      id: "pm-cliente",
      expectedDate: addDays(today, 11),
      type: "INGRESO",
      amountCents: 1850000,
      currency: "HNL",
      sourceAccountId: null,
      sourceCardId: null,
      destinationAccountId: "acc-bac",
      destinationCardId: null,
      categoryId: "cat-cli",
      description: "Pago factura cliente desarrollo web",
      includeInAvailable: false,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
      confirmedTransactionId: null,
    },
    {
      id: "pm-pago-bac1",
      expectedDate: addDays(today, 3),
      type: "PAGO_TARJETA",
      amountCents: 600000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      sourceCardId: null,
      destinationAccountId: null,
      destinationCardId: "card-bac1",
      categoryId: null,
      description: "Pago programado tarjeta BAC1",
      includeInAvailable: false,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
      confirmedTransactionId: null,
    },
    {
      id: "pm-alquiler-rec",
      expectedDate: addDays(today, 7),
      type: "GASTO",
      amountCents: 850000,
      currency: "HNL",
      sourceAccountId: "acc-bp",
      sourceCardId: null,
      destinationAccountId: null,
      destinationCardId: null,
      categoryId: "cat-viv",
      description: "Alquiler mensual apartamento",
      includeInAvailable: false,
      recurrence: "MENSUAL",
      status: "PENDIENTE",
      confirmedTransactionId: null,
    },
    {
      id: "pm-quincena-rec",
      expectedDate: addDays(today, 19),
      type: "INGRESO",
      amountCents: 2200000,
      currency: "HNL",
      sourceAccountId: null,
      sourceCardId: null,
      destinationAccountId: "acc-bp",
      destinationCardId: null,
      categoryId: "cat-sal",
      description: "Quincena laboral recurrente",
      includeInAvailable: false,
      recurrence: "QUINCENAL",
      status: "PENDIENTE",
      confirmedTransactionId: null,
    },
    {
      id: "pm-overdue",
      expectedDate: addDays(today, -4),
      type: "GASTO",
      amountCents: 165000,
      currency: "HNL",
      sourceAccountId: "acc-atl",
      sourceCardId: null,
      destinationAccountId: null,
      destinationCardId: null,
      categoryId: "cat-serv",
      description: "Factura energía eléctrica ENEE (sin confirmar)",
      includeInAvailable: false,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
      confirmedTransactionId: null,
    },
  ];

  const seedAuditRaw: Array<{
    type: "EXCHANGE_RATE_CREATED" | "TRANSACTION_VOICE_CREATED";
    entityType: string;
    entityId: string;
    payload: Record<string, unknown>;
    createdAt: string;
  }> = [
    {
      type: "EXCHANGE_RATE_CREATED",
      entityType: "ExchangeRate",
      entityId: "fx-3",
      payload: { rateScaled: 254800, effectiveDate: addDays(today, -10), source: "MANUAL" },
      createdAt: `${addDays(today, -10)}T09:00:00.000Z`,
    },
    {
      type: "TRANSACTION_VOICE_CREATED",
      entityType: "Transaction",
      entityId: "tx-23",
      payload: {
        type: "PAGO_TARJETA",
        amountCents: 450000,
        currency: "HNL",
        originalTranscript: "Transferí 4,500 lempiras de Banpaís a la tarjeta BAC1",
      },
      createdAt: `${addDays(today, -10)}T14:20:00.000Z`,
    },
    {
      type: "TRANSACTION_VOICE_CREATED",
      entityType: "Transaction",
      entityId: "tx-25",
      payload: {
        type: "GASTO",
        amountCents: 2500,
        currency: "USD",
        originalTranscript: "Pagué 25 dólares en Spotify con BAC2",
      },
      createdAt: `${addDays(today, -8)}T16:05:00.000Z`,
    },
    {
      type: "TRANSACTION_VOICE_CREATED",
      entityType: "Transaction",
      entityId: "tx-26",
      payload: {
        type: "GASTO",
        amountCents: 138000,
        currency: "HNL",
        originalTranscript: "Gasté 1,380 lempiras en gasolina con la tarjeta BAC1",
      },
      createdAt: `${addDays(today, -6)}T18:10:00.000Z`,
    },
    {
      type: "TRANSACTION_VOICE_CREATED",
      entityType: "Transaction",
      entityId: "tx-31",
      payload: {
        type: "GASTO",
        amountCents: 18500,
        currency: "HNL",
        originalTranscript: "Gasté 185 en café en efectivo ayer",
      },
      createdAt: `${addDays(today, -1)}T10:30:00.000Z`,
    },
  ];

  const auditEntries: AuditLogEntry[] = [];
  let prevHash = GENESIS_HASH;
  let seq = 1;
  for (const ev of seedAuditRaw) {
    const hash = computeAuditHash({
      previousHash: prevHash,
      sequence: seq,
      type: ev.type,
      payload: ev.payload,
      createdAt: ev.createdAt,
    });
    auditEntries.push({
      id: `aud-seed-${seq}`,
      sequence: seq,
      type: ev.type,
      entityType: ev.entityType,
      entityId: ev.entityId,
      payload: ev.payload,
      previousHash: prevHash,
      hash,
      createdAt: ev.createdAt,
    });
    prevHash = hash;
    seq += 1;
  }

  const savingsGoals: SavingsGoal[] = [
    {
      id: "goal-emergencia",
      name: "Fondo de emergencia",
      targetAmountCents: 6000000, // L 60,000.00
      currentAmountCents: 3850000, // L 38,500.00
      currency: "HNL",
      targetDate: addDays(today, 180),
      linkedAccountId: "acc-bac",
      color: "#0ea5e9",
      notes: "3 meses de gastos fijos",
      status: "ACTIVA",
    },
    {
      id: "goal-roatan",
      name: "Viaje a Roatán",
      targetAmountCents: 120000, // $ 1,200.00
      currentAmountCents: 68000, // $ 680.00
      currency: "USD",
      targetDate: addDays(today, 110),
      linkedAccountId: "acc-usd",
      color: "#059669",
      notes: "Vuelos y hospedaje",
      status: "ACTIVA",
    },
    {
      id: "goal-vehiculo",
      name: "Mantenimiento vehículo",
      targetAmountCents: 1500000, // L 15,000.00
      currentAmountCents: 1500000, // L 15,000.00
      currency: "HNL",
      targetDate: addDays(today, -5),
      linkedAccountId: "acc-bp",
      color: "#7c3aed",
      notes: "Llantas y servicio mayor",
      status: "COMPLETADA",
    },
  ];

  const cardFinancings: CardFinancing[] = [
    {
      id: "fin-bac1-intra",
      cardId: "card-bac1",
      type: "INTRAFINANCIAMIENTO",
      description: "Laptop de trabajo (12 cuotas 0%)",
      currency: "HNL",
      principalCents: 2400000, // L 24,000.00
      commissionCents: 60000, // L 600.00
      installmentCents: 205000, // L 2,050.00/mes
      totalInstallments: 12,
      paidInstallments: 4,
      startDate: addDays(today, -120),
      status: "ACTIVO",
    },
    {
      id: "fin-bac1-extra",
      cardId: "card-bac1",
      type: "EXTRAFINANCIAMIENTO",
      description: "Remodelación oficina en casa",
      currency: "HNL",
      principalCents: 4500000, // L 45,000.00
      commissionCents: 135000, // L 1,350.00
      installmentCents: 242500, // L 2,425.00/mes
      totalInstallments: 24,
      paidInstallments: 3,
      startDate: addDays(today, -90),
      status: "ACTIVO",
    },
  ];

  return {
    settings: DEFAULT_APP_SETTINGS,
    exchangeRates,
    accounts,
    cards,
    categories,
    transactions,
    planned,
    savingsGoals,
    cardFinancings,
    auditEntries,
  };
}
