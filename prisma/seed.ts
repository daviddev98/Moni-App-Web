import { PrismaClient } from "@prisma/client";
import { DEFAULT_APP_SETTINGS } from "../src/application/ports/repositories";
import { deduplicateAliases, normalizeAlias } from "../src/domain/finance/account";
import {
  addDays,
  formatDateInHonduras,
  isValidCalendarDate,
  parseCalendarDate,
} from "../src/domain/shared/dates";
import { computeAuditHash, GENESIS_HASH } from "../src/infrastructure/audit/audit-chain";

const prisma = new PrismaClient();

function resolveReferenceDate(): string {
  const envRef = process.env.MONI_REFERENCE_DATE;
  if (envRef && isValidCalendarDate(envRef)) {
    return envRef;
  }
  return formatDateInHonduras(new Date());
}

function dayOf(dateStr: string): number {
  const p = parseCalendarDate(dateStr);
  return p.ok ? p.value.day : 15;
}

async function main() {
  const today = resolveReferenceDate();
  const baseStart = addDays(today, -95);
  console.log(`[Moni seed] Sembrando base de datos demo con fecha de referencia: ${today}`);

  // Clean existing tables in dependency order
  await prisma.auditLogEntry.deleteMany();
  await prisma.plannedMovement.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.categoryKeyword.deleteMany();
  await prisma.category.deleteMany();
  await prisma.creditCardAlias.deleteMany();
  await prisma.creditCard.deleteMany();
  await prisma.accountAlias.deleteMany();
  await prisma.account.deleteMany();
  await prisma.exchangeRate.deleteMany();
  await prisma.appSetting.deleteMany();

  // 1. Settings
  await prisma.appSetting.create({
    data: {
      key: "appSettings",
      value: JSON.stringify(DEFAULT_APP_SETTINGS),
    },
  });

  // 2. Exchange rates (fictional realistic Honduras USD->HNL history)
  const rates = [
    { id: "fx-1", rateScaled: 251500, effectiveDate: addDays(today, -95), source: "MANUAL" },
    { id: "fx-2", rateScaled: 253200, effectiveDate: addDays(today, -45), source: "MANUAL" },
    { id: "fx-3", rateScaled: 254800, effectiveDate: addDays(today, -10), source: "MANUAL" },
  ];
  for (const r of rates) {
    await prisma.exchangeRate.create({ data: r });
  }

  // 3. Liquid accounts (fictional realistic balances)
  const accountsData = [
    {
      id: "acc-bac",
      name: "BAC",
      type: "AHORRO",
      institution: "BAC Credomatic",
      currency: "HNL",
      initialBalanceCents: 1850000, // L 18,500.00
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#dc2626",
      aliases: ["bac", "cuenta bac", "ahorro bac", "la de bac"],
    },
    {
      id: "acc-atl",
      name: "Atlántida",
      type: "AHORRO",
      institution: "Banco Atlántida",
      currency: "HNL",
      initialBalanceCents: 920000, // L 9,200.00
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#e11d48",
      aliases: ["atl", "atlantida", "atlántida", "cuenta atlantida"],
    },
    {
      id: "acc-bp",
      name: "Banpaís",
      type: "AHORRO",
      institution: "Banco del País",
      currency: "HNL",
      initialBalanceCents: 1460000, // L 14,600.00
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#2563eb",
      aliases: ["bp", "banpais", "banpaís", "la de banpaís", "cuenta banpais"],
    },
    {
      id: "acc-efe",
      name: "Efectivo",
      type: "EFECTIVO",
      institution: null,
      currency: "HNL",
      initialBalanceCents: 420000, // L 4,200.00
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#059669",
      aliases: ["efe", "efectivo", "cash", "en mano", "billetera"],
    },
    {
      id: "acc-pts",
      name: "Puntos BAC",
      type: "PUNTOS",
      institution: "BAC Credomatic",
      currency: "HNL",
      initialBalanceCents: 185000, // L 1,850.00
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#d97706",
      aliases: ["pts bac", "puntos", "puntos bac"],
    },
    {
      id: "acc-usd",
      name: "Ahorro USD BAC",
      type: "AHORRO",
      institution: "BAC Credomatic",
      currency: "USD",
      initialBalanceCents: 38000, // $ 380.00
      initialBalanceDate: baseStart,
      includeInLiquidity: true,
      color: "#0d9488",
      aliases: ["ahorro usd", "cuenta dolares", "bac usd", "dolares bac"],
    },
  ];

  for (const a of accountsData) {
    await prisma.account.create({
      data: {
        id: a.id,
        name: a.name,
        type: a.type,
        institution: a.institution,
        currency: a.currency,
        initialBalanceCents: a.initialBalanceCents,
        initialBalanceDate: a.initialBalanceDate,
        includeInLiquidity: a.includeInLiquidity,
        color: a.color,
        aliases: {
          create: deduplicateAliases(a.aliases).map((alias) => ({
            alias,
            normalizedAlias: normalizeAlias(alias),
          })),
        },
      },
    });
  }

  // 4. Dual-currency credit cards (statement/due days computed relative to `today`!)
  // - BAC1: pago próximo en 3 días (with paymentDueDay relative to today+3)
  // - BAC2: corte próximo en 2 días, custom reminderDaysBefore [7, 3, 1], reminderForStatement=true
  // - FIC1: vencida con saldo (paymentDueDay = today-3, statementDay = 31 for short-month clamping!)
  // - FIC2: saldo 0 cuya fecha de pago ya pasó (paymentDueDay = today-4, statementDay = 30 -> NOT overdue!)
  // - ATL: recordatorios desactivados (remindersEnabled = false)
  const bac1Due = dayOf(addDays(today, 3));
  const bac1Stmt = dayOf(addDays(today, -12));
  const bac2Stmt = dayOf(addDays(today, 2));
  const bac2Due = dayOf(addDays(today, 17)); // pago en el mes siguiente al corte!
  const fic1Due = dayOf(addDays(today, -3));
  const fic2Due = dayOf(addDays(today, -4));

  const cardsData = [
    {
      id: "card-bac1",
      name: "BAC1",
      bank: "BAC Credomatic",
      description: "Visa Clásica — gastos diarios, supermercado y combustible en lempiras",
      initialDebtHnlCents: 980000, // L 9,800.00
      initialDebtUsdCents: 9500, // $ 95.00
      initialBalanceDate: baseStart,
      statementDay: bac1Stmt,
      paymentDueDay: bac1Due,
      remindersEnabled: true,
      reminderDaysBeforeJson: null, // uses global [5,3,1]
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 7500000,
      creditLimitUsdCents: 300000,
      aliases: ["bac1", "bac uno", "bac 1", "la bac uno", "tarjeta bac1"],
    },
    {
      id: "card-bac2",
      name: "BAC2",
      bank: "BAC Credomatic",
      description: "Mastercard Gold — suscripciones digitales y compras en línea en dólares",
      initialDebtHnlCents: 310000, // L 3,100.00
      initialDebtUsdCents: 18500, // $ 185.00
      initialBalanceDate: baseStart,
      statementDay: bac2Stmt,
      paymentDueDay: bac2Due,
      remindersEnabled: true,
      reminderDaysBeforeJson: JSON.stringify([7, 3, 1]),
      reminderForStatement: true,
      reminderForPayment: true,
      creditLimitHnlCents: 5000000,
      creditLimitUsdCents: 250000,
      aliases: ["bac2", "bac dos", "bac 2", "la bac dos", "tarjeta bac2"],
    },
    {
      id: "card-fic1",
      name: "FIC1",
      bank: "Ficohsa",
      description: "Visa Cashback — compras del hogar y pagos de servicios",
      initialDebtHnlCents: 640000, // L 6,400.00
      initialDebtUsdCents: 4200, // $ 42.00
      initialBalanceDate: baseStart,
      statementDay: 31, // demuestra regla de meses cortos (31 -> 28/30)
      paymentDueDay: fic1Due,
      remindersEnabled: true,
      reminderDaysBeforeJson: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 6000000,
      creditLimitUsdCents: 200000,
      aliases: ["fic1", "fic uno", "ficohsa uno", "fic 1", "tarjeta fic1"],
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
      paymentDueDay: fic2Due, // fecha pasada pero saldo 0 -> NO vencida!
      remindersEnabled: true,
      reminderDaysBeforeJson: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 4000000,
      creditLimitUsdCents: 150000,
      aliases: ["fic2", "fic dos", "ficohsa dos", "fic 2", "tarjeta fic2"],
    },
    {
      id: "card-atl",
      name: "ATL",
      bank: "Banco Atlántida",
      description: "Visa Puntos — restaurantes, café y entretenimiento (recordatorios apagados)",
      initialDebtHnlCents: 430000, // L 4,300.00
      initialDebtUsdCents: 0,
      initialBalanceDate: baseStart,
      statementDay: 14,
      paymentDueDay: 29,
      remindersEnabled: false,
      reminderDaysBeforeJson: null,
      reminderForStatement: false,
      reminderForPayment: true,
      creditLimitHnlCents: 4500000,
      creditLimitUsdCents: 150000,
      aliases: ["atl tarjeta", "tarjeta atlantida", "la atlántida", "atlantida", "tarjeta atl"],
    },
  ];

  for (const c of cardsData) {
    await prisma.creditCard.create({
      data: {
        id: c.id,
        name: c.name,
        bank: c.bank,
        description: c.description,
        initialDebtHnlCents: c.initialDebtHnlCents,
        initialDebtUsdCents: c.initialDebtUsdCents,
        initialBalanceDate: c.initialBalanceDate,
        statementDay: c.statementDay,
        paymentDueDay: c.paymentDueDay,
        remindersEnabled: c.remindersEnabled,
        reminderDaysBeforeJson: c.reminderDaysBeforeJson,
        reminderForStatement: c.reminderForStatement,
        reminderForPayment: c.reminderForPayment,
        creditLimitHnlCents: c.creditLimitHnlCents,
        creditLimitUsdCents: c.creditLimitUsdCents,
        aliases: {
          create: deduplicateAliases(c.aliases).map((alias) => ({
            alias,
            normalizedAlias: normalizeAlias(alias),
          })),
        },
      },
    });
  }

  // 5. Categories (Section 3.6)
  const categoriesData = [
    { id: "cat-alim", name: "Alimentación", kind: "GASTO", icon: "Utensils", color: "#ea580c", keywords: ["panaderia", "verduras", "frutas", "mercado", "pulperia"] },
    { id: "cat-super", name: "Supermercado", kind: "GASTO", icon: "ShoppingCart", color: "#16a34a", keywords: ["super", "súper", "supermercado", "despensa", "la colonia", "paiz", "walmart", "pricesmart"] },
    { id: "cat-comb", name: "Combustible/Transporte", kind: "GASTO", icon: "Fuel", color: "#f59e0b", keywords: ["gasolina", "combustible", "diesel", "taxi", "uber", "indrive", "peaje", "parqueo", "puma", "uno"] },
    { id: "cat-viv", name: "Vivienda", kind: "GASTO", icon: "Home", color: "#0284c7", keywords: ["alquiler", "renta", "hipoteca", "condominio", "mantenimiento"] },
    { id: "cat-serv", name: "Servicios", kind: "GASTO", icon: "Zap", color: "#0891b2", keywords: ["luz", "energia", "enee", "agua", "internet", "claro", "tigo", "telefono", "cable"] },
    { id: "cat-salud", name: "Salud", kind: "GASTO", icon: "HeartPulse", color: "#e11d48", keywords: ["farmacia", "medicina", "doctor", "consulta", "clinica", "kielsa", "laboratorio"] },
    { id: "cat-edu", name: "Educación", kind: "GASTO", icon: "GraduationCap", color: "#4f46e5", keywords: ["curso", "universidad", "colegio", "libro", "libros", "matricula"] },
    { id: "cat-ent", name: "Entretenimiento/Suscripciones", kind: "GASTO", icon: "Tv", color: "#9333ea", keywords: ["spotify", "netflix", "disney", "youtube", "icloud", "cine", "suscripcion", "suscripción", "chatgpt"] },
    { id: "cat-rest", name: "Restaurantes", kind: "GASTO", icon: "Coffee", color: "#d97706", keywords: ["cafe", "café", "almuerzo", "cena", "desayuno", "comida", "restaurante", "baleadas", "espresso"] },
    { id: "cat-comp", name: "Compras", kind: "GASTO", icon: "ShoppingBag", color: "#db2777", keywords: ["ropa", "zapatos", "amazon", "tienda", "regalo", "ferreteria"] },
    { id: "cat-deud", name: "Deudas/Préstamos", kind: "GASTO", icon: "Landmark", color: "#64748b", keywords: ["prestamo", "préstamo", "cuota", "financiamiento"] },
    { id: "cat-otros", name: "Otros", kind: "GASTO", icon: "Tag", color: "#475569", keywords: ["varios", "otro", "miscelaneo"] },
    { id: "cat-sal", name: "Salario/Quincena", kind: "INGRESO", icon: "Wallet", color: "#10b981", keywords: ["salario", "quincena", "sueldo", "planilla", "aguinaldo", "catorceavo"] },
    { id: "cat-cli", name: "Honorarios/Clientes", kind: "INGRESO", icon: "Briefcase", color: "#0d9488", keywords: ["cliente", "honorarios", "consultoria", "factura", "proyecto", "freelance"] },
    { id: "cat-neg", name: "Negocio", kind: "INGRESO", icon: "Store", color: "#2563eb", keywords: ["venta", "ventas", "negocio", "comision"] },
    { id: "cat-oing", name: "Otros ingresos", kind: "INGRESO", icon: "PlusCircle", color: "#6366f1", keywords: ["reembolso", "devolucion", "bono", "premio", "interes"] },
  ];

  for (const cat of categoriesData) {
    await prisma.category.create({
      data: {
        id: cat.id,
        name: cat.name,
        kind: cat.kind,
        icon: cat.icon,
        color: cat.color,
        keywords: {
          create: deduplicateAliases(cat.keywords).map((keyword) => ({
            keyword,
            normalizedKeyword: normalizeAlias(keyword),
          })),
        },
      },
    });
  }

  // 6. Real transactions spanning ~2.5 months (current month and 2 previous months)
  const transactionsData = [
    // ~2 months ago
    { id: "tx-01", date: addDays(today, -72), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena laboral", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-02", date: addDays(today, -68), type: "GASTO", amountCents: 850000, currency: "HNL", sourceAccountId: "acc-bp", categoryId: "cat-viv", description: "Alquiler mensual apartamento", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-03", date: addDays(today, -65), type: "GASTO", amountCents: 385000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-super", description: "Supermercado La Colonia", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-04", date: addDays(today, -62), type: "GASTO", amountCents: 1899, currency: "USD", sourceCardId: "card-bac2", categoryId: "cat-ent", description: "Netflix + Spotify Duo", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-05", date: addDays(today, -58), type: "GASTO", amountCents: 125000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comb", description: "Gasolina Puma Boulevar Morazán", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-06", date: addDays(today, -56), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena fin de mes", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-07", date: addDays(today, -52), type: "PAGO_TARJETA", amountCents: 550000, currency: "HNL", sourceAccountId: "acc-bp", destinationCardId: "card-bac1", sourceDebitedCents: 550000, sourceCurrency: "HNL", destinationAmountCents: 550000, destinationCurrency: "HNL", description: "Pago parcial tarjeta BAC1", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-08", date: addDays(today, -48), type: "GASTO", amountCents: 195000, currency: "HNL", sourceCardId: "card-fic1", categoryId: "cat-serv", description: "Internet Claro + Energía ENEE", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-09", date: addDays(today, -44), type: "INGRESO", amountCents: 950000, currency: "HNL", destinationAccountId: "acc-bac", categoryId: "cat-cli", description: "Consultoría sitio web cliente local", origin: "MANUAL", status: "ACTIVO" },

    // ~1 month ago
    { id: "tx-10", date: addDays(today, -41), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena laboral", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-11", date: addDays(today, -39), type: "GASTO", amountCents: 850000, currency: "HNL", sourceAccountId: "acc-bp", categoryId: "cat-viv", description: "Alquiler mensual apartamento", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-12", date: addDays(today, -36), type: "GASTO", amountCents: 412000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-super", description: "Despensa PriceSmart", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-13", date: addDays(today, -34), type: "GASTO", amountCents: 110000, currency: "HNL", sourceCardId: "card-atl", categoryId: "cat-rest", description: "Cena familiar restaurante", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-14", date: addDays(today, -32), type: "GASTO", amountCents: 2499, currency: "USD", sourceCardId: "card-bac2", categoryId: "cat-ent", description: "Suscripciones cloud y streaming", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-15", date: addDays(today, -29), type: "TRANSFERENCIA", amountCents: 400000, currency: "HNL", sourceAccountId: "acc-bp", destinationAccountId: "acc-bac", sourceDebitedCents: 400000, sourceCurrency: "HNL", destinationAmountCents: 400000, destinationCurrency: "HNL", description: "Ahorro mensual a cuenta BAC", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-16", date: addDays(today, -26), type: "INGRESO", amountCents: 2150000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Quincena fin de mes", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-17", date: addDays(today, -24), type: "PAGO_TARJETA", amountCents: 12000, currency: "USD", sourceAccountId: "acc-bp", destinationCardId: "card-bac2", sourceDebitedCents: 303840, sourceCurrency: "HNL", destinationAmountCents: 12000, destinationCurrency: "USD", appliedExchangeRateScaled: 253200, description: "Pago deuda USD tarjeta BAC2", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-18", date: addDays(today, -21), type: "GASTO", amountCents: 145000, currency: "HNL", sourceCardId: "card-fic1", categoryId: "cat-salud", description: "Farmacia Kielsa y vitaminas", origin: "MANUAL", status: "ACTIVO" },

    // Current month (rich activity for dashboard charts!)
    { id: "tx-19", date: addDays(today, -15), type: "INGRESO", amountCents: 2200000, currency: "HNL", destinationAccountId: "acc-bp", categoryId: "cat-sal", description: "Primera quincena del mes", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-20", date: addDays(today, -14), type: "GASTO", amountCents: 850000, currency: "HNL", sourceAccountId: "acc-bp", categoryId: "cat-viv", description: "Alquiler apartamento", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-21", date: addDays(today, -12), type: "GASTO", amountCents: 365000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-super", description: "Supermercado Paiz", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-22", date: addDays(today, -11), type: "GASTO", amountCents: 185000, currency: "HNL", sourceCardId: "card-fic1", categoryId: "cat-serv", description: "Internet Tigo Hogar y celular", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-23", date: addDays(today, -10), type: "PAGO_TARJETA", amountCents: 450000, currency: "HNL", sourceAccountId: "acc-bp", destinationCardId: "card-bac1", sourceDebitedCents: 450000, sourceCurrency: "HNL", destinationAmountCents: 450000, destinationCurrency: "HNL", description: "Abono tarjeta BAC1", origin: "VOZ", originalTranscript: "Transferí 4,500 lempiras de Banpaís a la tarjeta BAC1", parserUsed: "DETERMINISTIC", confidence: 0.96, status: "ACTIVO" },
    { id: "tx-24", date: addDays(today, -9), type: "INGRESO", amountCents: 1250000, currency: "HNL", destinationAccountId: "acc-bac", categoryId: "cat-cli", description: "Anticipo cliente desarrollo app", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-25", date: addDays(today, -8), type: "GASTO", amountCents: 2500, currency: "USD", sourceCardId: "card-bac2", categoryId: "cat-ent", description: "Spotify y herramientas digitales", origin: "VOZ", originalTranscript: "Pagué 25 dólares en Spotify con BAC2", parserUsed: "DETERMINISTIC", confidence: 0.94, status: "ACTIVO" },
    { id: "tx-26", date: addDays(today, -6), type: "GASTO", amountCents: 138000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comb", description: "Gasolina tanque lleno", origin: "VOZ", originalTranscript: "Gasté 1,380 lempiras en gasolina con la tarjeta BAC1", parserUsed: "DETERMINISTIC", confidence: 0.97, status: "ACTIVO" },
    { id: "tx-27", date: addDays(today, -5), type: "GASTO", amountCents: 98000, currency: "HNL", sourceCardId: "card-atl", categoryId: "cat-rest", description: "Almuerzo con equipo", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-28", date: addDays(today, -4), type: "GASTO", amountCents: 48000, currency: "HNL", sourceAccountId: "acc-efe", categoryId: "cat-alim", description: "Frutas, panadería y pulpería", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-29", date: addDays(today, -3), type: "GASTO", amountCents: 245000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comp", description: "Regalos de temporada", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-30", date: addDays(today, -2), type: "TRANSFERENCIA", amountCents: 200000, currency: "HNL", sourceAccountId: "acc-bp", destinationAccountId: "acc-efe", sourceDebitedCents: 200000, sourceCurrency: "HNL", destinationAmountCents: 200000, destinationCurrency: "HNL", description: "Retiro efectivo para gastos semana", origin: "MANUAL", status: "ACTIVO" },
    { id: "tx-31", date: addDays(today, -1), type: "GASTO", amountCents: 18500, currency: "HNL", sourceAccountId: "acc-efe", categoryId: "cat-rest", description: "Café y baleadas", origin: "VOZ", originalTranscript: "Gasté 185 en café en efectivo ayer", parserUsed: "DETERMINISTIC", confidence: 0.91, status: "ACTIVO" },
    // Voided transaction example (must NOT affect balances or totals!)
    { id: "tx-32", date: addDays(today, -2), type: "GASTO", amountCents: 500000, currency: "HNL", sourceCardId: "card-bac1", categoryId: "cat-comp", description: "Cargo duplicado de prueba", origin: "MANUAL", status: "ANULADO", voidReason: "Se registró dos veces por error" },
  ];

  for (const tx of transactionsData) {
    await prisma.transaction.create({ data: tx });
  }

  // 7. Planned movements (proyección & notebook expected incomes)
  const plannedData = [
    {
      id: "pm-quincena",
      expectedDate: addDays(today, 4), // e.g. 30-Dic!
      type: "INGRESO",
      amountCents: 2200000, // L 22,000.00
      currency: "HNL",
      destinationAccountId: "acc-bp",
      categoryId: "cat-sal",
      description: "Quincena fin de mes (incluida en disponible)",
      includeInAvailable: true,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
    },
    {
      id: "pm-cliente",
      expectedDate: addDays(today, 11), // e.g. 06-Ene!
      type: "INGRESO",
      amountCents: 1850000, // L 18,500.00
      currency: "HNL",
      destinationAccountId: "acc-bac",
      categoryId: "cat-cli",
      description: "Pago factura cliente desarrollo web",
      includeInAvailable: false,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
    },
    {
      id: "pm-pago-bac1",
      expectedDate: addDays(today, 3),
      type: "PAGO_TARJETA",
      amountCents: 600000, // L 6,000.00 (no cambia posición neta!)
      currency: "HNL",
      sourceAccountId: "acc-bp",
      destinationCardId: "card-bac1",
      description: "Pago programado tarjeta BAC1",
      includeInAvailable: false,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
    },
    {
      id: "pm-alquiler-rec",
      expectedDate: addDays(today, 7),
      type: "GASTO",
      amountCents: 850000, // L 8,500.00
      currency: "HNL",
      sourceAccountId: "acc-bp",
      categoryId: "cat-viv",
      description: "Alquiler mensual apartamento",
      includeInAvailable: false,
      recurrence: "MENSUAL",
      status: "PENDIENTE",
    },
    {
      id: "pm-quincena-rec",
      expectedDate: addDays(today, 19),
      type: "INGRESO",
      amountCents: 2200000,
      currency: "HNL",
      destinationAccountId: "acc-bp",
      categoryId: "cat-sal",
      description: "Quincena laboral recurrente",
      includeInAvailable: false,
      recurrence: "QUINCENAL",
      status: "PENDIENTE",
    },
    {
      id: "pm-overdue",
      expectedDate: addDays(today, -4),
      type: "GASTO",
      amountCents: 165000, // L 1,650.00
      currency: "HNL",
      sourceAccountId: "acc-atl",
      categoryId: "cat-serv",
      description: "Factura energía eléctrica ENEE (sin confirmar)",
      includeInAvailable: false,
      recurrence: "NINGUNA",
      status: "PENDIENTE",
    },
  ];

  for (const pm of plannedData) {
    await prisma.plannedMovement.create({ data: pm });
  }

  // 8. Seed immutable audit log chain
  const auditEvents: Array<{
    type: "EXCHANGE_RATE_CREATED" | "ACCOUNT_CREATED" | "CARD_CREATED" | "TRANSACTION_VOICE_CREATED";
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

  let prevHash = GENESIS_HASH;
  let seq = 1;
  for (const ev of auditEvents) {
    const hash = computeAuditHash({
      previousHash: prevHash,
      sequence: seq,
      type: ev.type,
      payload: ev.payload,
      createdAt: ev.createdAt,
    });
    await prisma.auditLogEntry.create({
      data: {
        id: `aud-seed-${seq}`,
        sequence: seq,
        type: ev.type,
        entityType: ev.entityType,
        entityId: ev.entityId,
        payloadJson: JSON.stringify(ev.payload),
        previousHash: prevHash,
        hash,
        createdAt: ev.createdAt,
      },
    });
    prevHash = hash;
    seq += 1;
  }

  console.log(
    `[Moni seed] Listo: ${accountsData.length} cuentas, ${cardsData.length} tarjetas bimoneda, ${categoriesData.length} categorías, ${transactionsData.length} movimientos, ${plannedData.length} proyectados, ${auditEvents.length} entradas de auditoría.`
  );
}

main()
  .catch((err) => {
    console.error("[Moni seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
