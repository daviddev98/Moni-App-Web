import { z } from "zod";
import { isValidCalendarDate, type CalendarDate } from "@/domain/shared/dates";
import type { Currency } from "@/domain/shared/money";
import { matchAccountsAndCards, type AccountRef, type CardRef } from "@/domain/voice/account-matcher";
import type { CategoryRef } from "@/domain/voice/category-matcher";
import {
  classifyConfidence,
  DEFAULT_CONFIDENCE_THRESHOLDS,
  type ConfidenceThresholds,
} from "@/domain/voice/confidence";
import type { VoiceOperationType } from "@/domain/voice/operation-detector";
import {
  buildVoiceAgentMessage,
  classifyFollowUpIntentDeterministic,
  type VoiceAgentFollowUpIntent,
} from "@/domain/voice/voice-agent-message";
import {
  parseSpanishVoiceCommand,
  type ParsedVoiceCommand,
  type VoiceAmbiguity,
} from "@/domain/voice/voice-command";

export interface GeminiVoiceConfig {
  readonly apiKey: string | null;
  readonly model: string;
  readonly ttsModel: string;
  readonly ttsVoice: string;
}

export function getGeminiConfig(): GeminiVoiceConfig {
  const rawKey = process.env.GEMINI_API_KEY?.trim() || process.env.MONI_LLM_API_KEY?.trim() || "";
  return {
    apiKey: rawKey.length > 0 ? rawKey : null,
    model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    ttsModel: process.env.GEMINI_TTS_MODEL?.trim() || "gemini-2.5-flash-preview-tts",
    ttsVoice: process.env.GEMINI_TTS_VOICE?.trim() || "Aoede",
  };
}

export function isGeminiConfigured(): boolean {
  return getGeminiConfig().apiKey !== null;
}

export interface GeminiVoiceCatalog {
  readonly today: CalendarDate;
  readonly defaultCurrency: Currency;
  readonly accounts: readonly AccountRef[];
  readonly cards: readonly (CardRef & { readonly description?: string | null })[];
  readonly categories: readonly CategoryRef[];
  readonly confidenceThresholds?: ConfidenceThresholds;
}

const geminiAmbiguitySchema = z.object({
  field: z.enum(["operationType", "source", "destination", "currency"]),
  message: z.string(),
  options: z.array(z.object({ value: z.string(), label: z.string() })),
});

const geminiDictationSchema = z.object({
  transcript: z.string(),
  operationType: z.enum(["GASTO", "INGRESO", "PAGO_TARJETA", "TRANSFERENCIA"]).nullable(),
  amountCents: z.number().int().positive().nullable(),
  currency: z.enum(["HNL", "USD"]).default("HNL"),
  currencyInferred: z.boolean().default(false),
  sourceAccountId: z.string().nullable().default(null),
  sourceCardId: z.string().nullable().default(null),
  destinationAccountId: z.string().nullable().default(null),
  destinationCardId: z.string().nullable().default(null),
  categoryId: z.string().nullable().default(null),
  date: z.string().nullable().default(null),
  dateExplicit: z.boolean().default(false),
  description: z.string().default(""),
  isPlannedSuggestion: z.boolean().default(false),
  overallConfidence: z.number().min(0).max(1).default(0.9),
  ambiguities: z.array(geminiAmbiguitySchema).default([]),
  warnings: z.array(z.string()).default([]),
  agentMessage: z.string(),
});

const geminiFollowUpSchema = z.object({
  userReplyTranscript: z.string().default(""),
  intent: z.enum(["CONFIRM", "MODIFY", "CANCEL", "CLARIFY"]),
  patch: z
    .object({
      operationType: z.enum(["GASTO", "INGRESO", "PAGO_TARJETA", "TRANSFERENCIA"]).nullable().optional(),
      amountCents: z.number().int().positive().nullable().optional(),
      currency: z.enum(["HNL", "USD"]).optional(),
      sourceAccountId: z.string().nullable().optional(),
      sourceCardId: z.string().nullable().optional(),
      destinationAccountId: z.string().nullable().optional(),
      destinationCardId: z.string().nullable().optional(),
      categoryId: z.string().nullable().optional(),
      date: z.string().nullable().optional(),
      description: z.string().optional(),
      isPlannedSuggestion: z.boolean().optional(),
    })
    .default({}),
  ambiguities: z.array(geminiAmbiguitySchema).default([]),
  agentMessage: z.string(),
});

type FetchLike = typeof fetch;

interface GeminiGenerateContentResponse {
  readonly candidates?: readonly {
    readonly content?: {
      readonly parts?: readonly {
        readonly text?: string;
        readonly inlineData?: {
          readonly mimeType?: string;
          readonly data?: string;
        };
      }[];
    };
  }[];
  readonly error?: { readonly message?: string; readonly code?: number };
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return match?.[1]?.trim() ?? trimmed;
}

function buildCatalogPromptSection(catalog: GeminiVoiceCatalog): string {
  const accountsJson = JSON.stringify(
    catalog.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      aliases: a.aliases,
    }))
  );
  const cardsJson = JSON.stringify(
    catalog.cards.map((c) => ({
      id: c.id,
      name: c.name,
      bank: c.bank ?? "",
      description: c.description ?? "",
      aliases: c.aliases,
    }))
  );
  const categoriesJson = JSON.stringify(
    catalog.categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      keywords: c.keywords,
    }))
  );

  return [
    `Fecha actual (hoy, zona America/Tegucigalpa): ${catalog.today}`,
    `Moneda por defecto: ${catalog.defaultCurrency}`,
    `Cuentas líquidas disponibles: ${accountsJson}`,
    `Tarjetas de crédito bimoneda disponibles: ${cardsJson}`,
    `Categorías disponibles: ${categoriesJson}`,
  ].join("\n");
}

function computeMissingFields(draft: {
  operationType: VoiceOperationType | null;
  amountCents: number | null;
  sourceAccountId: string | null;
  sourceCardId: string | null;
  destinationAccountId: string | null;
  destinationCardId: string | null;
  categoryId: string | null;
}): string[] {
  const missing: string[] = [];
  if (!draft.operationType) missing.push("operationType");
  if (draft.amountCents === null || draft.amountCents <= 0) missing.push("amountCents");

  if (draft.operationType === "GASTO") {
    if (!draft.sourceAccountId && !draft.sourceCardId) missing.push("source");
    if (!draft.categoryId) missing.push("categoryId");
  } else if (draft.operationType === "INGRESO") {
    if (!draft.destinationAccountId && !draft.destinationCardId) missing.push("destination");
    if (!draft.categoryId) missing.push("categoryId");
  } else if (draft.operationType === "PAGO_TARJETA") {
    if (!draft.sourceAccountId) missing.push("source");
    if (!draft.destinationCardId) missing.push("destination");
  } else if (draft.operationType === "TRANSFERENCIA") {
    if (!draft.sourceAccountId) missing.push("source");
    if (!draft.destinationAccountId) missing.push("destination");
  }
  return missing;
}

function sanitizeParsedResult(
  raw: z.infer<typeof geminiDictationSchema>,
  catalog: GeminiVoiceCatalog
): { readonly draft: ParsedVoiceCommand; readonly agentMessage: string } {
  const validAccIds = new Set(catalog.accounts.map((a) => a.id));
  const validCardIds = new Set(catalog.cards.map((c) => c.id));
  const validCatIds = new Set(catalog.categories.map((c) => c.id));

  let sourceAccountId = raw.sourceAccountId && validAccIds.has(raw.sourceAccountId) ? raw.sourceAccountId : null;
  let sourceCardId = raw.sourceCardId && validCardIds.has(raw.sourceCardId) ? raw.sourceCardId : null;
  let destinationAccountId =
    raw.destinationAccountId && validAccIds.has(raw.destinationAccountId)
      ? raw.destinationAccountId
      : null;
  let destinationCardId =
    raw.destinationCardId && validCardIds.has(raw.destinationCardId) ? raw.destinationCardId : null;

  // Enforce mutually exclusive source / destination
  if (sourceAccountId && sourceCardId) {
    sourceAccountId = null;
  }
  if (destinationAccountId && destinationCardId) {
    destinationAccountId = null;
  }

  // Enforce operation-specific routing
  if (raw.operationType === "GASTO") {
    destinationAccountId = null;
    destinationCardId = null;
  } else if (raw.operationType === "INGRESO") {
    sourceAccountId = null;
    sourceCardId = null;
  } else if (raw.operationType === "PAGO_TARJETA") {
    sourceCardId = null;
    destinationAccountId = null;
  } else if (raw.operationType === "TRANSFERENCIA") {
    sourceCardId = null;
    destinationCardId = null;
  }

  const categoryId =
    (raw.operationType === "GASTO" || raw.operationType === "INGRESO") &&
    raw.categoryId &&
    validCatIds.has(raw.categoryId)
      ? raw.categoryId
      : null;

  const fallbackCat =
    raw.operationType === "INGRESO"
      ? catalog.categories.find((c) => c.kind === "INGRESO" && c.name.toLowerCase().startsWith("otros"))
      : raw.operationType === "GASTO"
        ? catalog.categories.find((c) => c.kind === "GASTO" && c.name.toLowerCase().startsWith("otros"))
        : undefined;

  const date = raw.date && isValidCalendarDate(raw.date) ? raw.date : catalog.today;
  const missingFields = computeMissingFields({
    operationType: raw.operationType,
    amountCents: raw.amountCents,
    sourceAccountId,
    sourceCardId,
    destinationAccountId,
    destinationCardId,
    categoryId,
  });

  const ambiguities: VoiceAmbiguity[] = raw.ambiguities.filter((a) => a.options.length > 0);

  let overall = raw.overallConfidence;
  if (missingFields.includes("amountCents") || missingFields.includes("operationType")) {
    overall = Math.min(overall, 0.45);
  } else if (missingFields.length > 0 || ambiguities.length > 0) {
    overall = Math.min(overall, 0.75);
  }
  overall = Math.max(0, Math.min(1, Math.round(overall * 100) / 100));

  const thresholds = catalog.confidenceThresholds ?? DEFAULT_CONFIDENCE_THRESHOLDS;
  const confidenceLevel = classifyConfidence(overall, thresholds);

  const draft: ParsedVoiceCommand = {
    parserSource: "LLM",
    originalTranscript: raw.transcript.trim(),
    normalizedText: raw.transcript.trim().toLowerCase(),
    isPlannedSuggestion: raw.isPlannedSuggestion,
    operationType: raw.operationType,
    amountCents: raw.amountCents,
    currency: raw.currency,
    currencyInferred: raw.currencyInferred,
    sourceAccountId,
    sourceCardId,
    destinationAccountId,
    destinationCardId,
    categoryId,
    suggestedCategoryId: categoryId ?? fallbackCat?.id ?? null,
    date,
    dateExplicit: raw.dateExplicit,
    description: raw.description.trim() || "Movimiento por voz",
    fieldConfidence: {
      operationType: raw.operationType ? 0.96 : 0,
      amount: raw.amountCents ? 0.97 : 0,
      currency: raw.currencyInferred ? 0.72 : 0.98,
      source: sourceAccountId || sourceCardId ? 0.95 : 0,
      destination: destinationAccountId || destinationCardId ? 0.95 : 0,
      category: categoryId ? 0.94 : 0.2,
      date: raw.dateExplicit ? 0.95 : 0.88,
    },
    overallConfidence: overall,
    confidenceLevel,
    missingFields,
    ambiguities,
    warnings: raw.warnings,
  };

  const agentMessage =
    raw.agentMessage.trim().length > 0
      ? raw.agentMessage.trim()
      : buildVoiceAgentMessage(draft, {
          accounts: catalog.accounts,
          cards: catalog.cards,
          categories: catalog.categories,
          today: catalog.today,
        });

  return { draft, agentMessage };
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 500, 502, 503, 504]);
const MODEL_UNAVAILABLE_STATUSES = new Set([400, 404]);
const FALLBACK_GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
] as const;

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildModelCascade(primaryModel: string): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const m of [primaryModel, ...FALLBACK_GEMINI_MODELS]) {
    const trimmed = m.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      list.push(trimmed);
    }
  }
  return list;
}

async function callGeminiWithRetryAndFallback(params: {
  readonly apiKey: string;
  readonly primaryModel: string;
  readonly body: Record<string, unknown>;
  readonly fetchImpl?: FetchLike;
  readonly retryDelaysMs?: readonly number[];
}): Promise<GeminiGenerateContentResponse> {
  const doFetch = params.fetchImpl ?? fetch;
  const models = buildModelCascade(params.primaryModel);
  const delays = params.retryDelaysMs ?? [300, 650];
  const serializedBody = JSON.stringify(params.body);

  let lastError: Error = new Error("Gemini no disponible temporalmente.");

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        const response = await doFetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": params.apiKey,
          },
          body: serializedBody,
        });

        if (response.ok) {
          return (await response.json()) as GeminiGenerateContentResponse;
        }

        const errBody = await response.text().catch(() => "");
        lastError = new Error(`Gemini HTTP ${response.status}: ${errBody.slice(0, 160)}`);

        // Auth error: do not retry other models
        if (response.status === 401 || response.status === 403) {
          throw lastError;
        }

        // Model not found / unsupported: move immediately to next fallback model
        if (MODEL_UNAVAILABLE_STATUSES.has(response.status)) {
          break;
        }

        // Transient overload (503/429/5xx): retry with short backoff, then fall back to next model
        if (RETRYABLE_HTTP_STATUSES.has(response.status)) {
          const wait = delays[attempt];
          if (wait !== undefined) {
            await delayMs(wait);
            continue;
          }
          break;
        }

        break;
      } catch (err) {
        if (err instanceof Error && /Gemini HTTP (401|403)/.test(err.message)) {
          throw err;
        }
        lastError = err instanceof Error ? err : new Error("Error de red con Gemini");
        const wait = delays[attempt];
        if (wait !== undefined) {
          await delayMs(wait);
          continue;
        }
        break;
      }
    }
  }

  throw lastError;
}

export interface GeminiDictateInput {
  readonly audioBase64?: string;
  readonly audioMimeType?: string;
  readonly transcript?: string;
  readonly catalog: GeminiVoiceCatalog;
  readonly config?: GeminiVoiceConfig;
  readonly fetchImpl?: FetchLike;
}

export interface GeminiDictateOutput {
  readonly draft: ParsedVoiceCommand;
  readonly agentMessage: string;
}

export async function transcribeAndParseWithGemini(
  input: GeminiDictateInput
): Promise<GeminiDictateOutput> {
  const cfg = input.config ?? getGeminiConfig();
  if (!cfg.apiKey) {
    throw new Error("GEMINI_API_KEY no configurada");
  }

  const systemPrompt = `Eres Moni, un asistente de finanzas personales de Honduras amable, preciso y conciso.
Tu tarea es escuchar el audio (o leer el texto) del usuario en español hondureño/latinoamericano, transcribirlo fielmente y extraer un borrador estructurado de movimiento financiero usando EXCLUSIVAMENTE los IDs reales del catálogo.

Reglas financieras estrictas:
1. Montos siempre en CENTAVOS ENTEROS ("amountCents"): L 500 -> 50000; L 125.50 -> 12550; $25 -> 2500. Nunca uses decimales en amountCents.
2. Operaciones:
   - GASTO: comprar, gastar, "acabo de gastar", pagar en un comercio ("pagué 25 dólares en Spotify"). Origen = sourceAccountId O sourceCardId. Requiere categoryId de tipo GASTO.
   - INGRESO: recibir, cobrar, me pagaron, me depositaron. Destino = destinationAccountId (o raramente destinationCardId). Requiere categoryId de tipo INGRESO.
   - PAGO_TARJETA: pagar o abonar a una tarjeta propia desde una cuenta ("transferí 3,000 de Banpaís a BAC1", "pagué la tarjeta BAC1"). Origen = sourceAccountId, Destino = destinationCardId. categoryId = null.
   - TRANSFERENCIA: mover dinero entre dos cuentas propias. Origen = sourceAccountId, Destino = destinationAccountId. categoryId = null.
3. Ambigüedades y fonética hondureña:
   - "Ficosa" / "Ficohsa" refiere al banco Ficohsa. Si el usuario dice "la tarjeta de Ficohsa" sin especificar número y hay varias tarjetas de Ficohsa (ej. FIC1 y FIC2), NO adivines: deja sourceCardId en null y agrega una ambigüedad en "ambiguities" con field="source" y options=[{"value":"CARD:<id>","label":"Tarjeta <name>"}, ...].
   - Si dice "Atlántida" sin decir si es cuenta o tarjeta, agrega ambigüedad con ambas opciones ("ACCOUNT:<id>" y "CARD:<id>").
4. Fechas: usa formato YYYY-MM-DD relativo a "hoy". Frases futuras ("me pagan el 6 de enero", "voy a pagar el 30") deben poner isPlannedSuggestion=true.
5. Agente de voz natural ("agentMessage"):
   - Redacta 1 a 2 oraciones cortas, cálidas y naturales en español para leer en voz alta al usuario.
   - Resume exactamente lo entendido (tipo, monto con símbolo L o $, concepto, cuenta/tarjeta y fecha).
   - Si falta algún dato o hay ambigüedad (como varias tarjetas de Ficohsa), indícalo claramente y pregúntale qué elegir o modificar antes de guardar.
   - Si todo está completo, pregúntale si los datos están correctos o si desea modificar algo antes de guardar.
   - Nunca afirmes que ya se guardó el movimiento: siempre pide confirmación.

Devuelve ÚNICAMENTE un JSON válido con esta estructura exacta:
{
  "transcript": "texto transcrito fiel",
  "operationType": "GASTO" | "INGRESO" | "PAGO_TARJETA" | "TRANSFERENCIA" | null,
  "amountCents": number | null,
  "currency": "HNL" | "USD",
  "currencyInferred": boolean,
  "sourceAccountId": string | null,
  "sourceCardId": string | null,
  "destinationAccountId": string | null,
  "destinationCardId": string | null,
  "categoryId": string | null,
  "date": "YYYY-MM-DD" | null,
  "dateExplicit": boolean,
  "description": string,
  "isPlannedSuggestion": boolean,
  "overallConfidence": number,
  "ambiguities": [{ "field": "operationType"|"source"|"destination"|"currency", "message": string, "options": [{ "value": string, "label": string }] }],
  "warnings": [string],
  "agentMessage": string
}`;

  const parts: Array<
    | { readonly text: string }
    | { readonly inline_data: { readonly mime_type: string; readonly data: string } }
  > = [];

  if (input.audioBase64 && input.audioMimeType) {
    parts.push({
      inline_data: {
        mime_type: input.audioMimeType,
        data: input.audioBase64,
      },
    });
    parts.push({
      text: `${buildCatalogPromptSection(input.catalog)}\n\nTranscribe el audio del usuario en español y devuelve el JSON estructurado.`,
    });
  } else {
    parts.push({
      text: `${buildCatalogPromptSection(input.catalog)}\n\nFrase dictada por el usuario: "${input.transcript ?? ""}"\n\nAnaliza la frase y devuelve el JSON estructurado.`,
    });
  }

  const payload = await callGeminiWithRetryAndFallback({
    apiKey: cfg.apiKey,
    primaryModel: cfg.model,
    fetchImpl: input.fetchImpl,
    body: {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    },
  });

  const rawText = payload.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === "string")?.text;
  if (!rawText) {
    throw new Error("Gemini no devolvió texto JSON.");
  }

  const parsedJson: unknown = JSON.parse(stripJsonCodeFences(rawText));
  const validated = geminiDictationSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new Error(
      `Respuesta JSON inválida de Gemini: ${validated.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ")}`
    );
  }

  return sanitizeParsedResult(validated.data, input.catalog);
}

export interface VoiceFollowUpInput {
  readonly currentDraft: ParsedVoiceCommand;
  readonly audioBase64?: string;
  readonly audioMimeType?: string;
  readonly replyText?: string;
  readonly catalog: GeminiVoiceCatalog;
  readonly config?: GeminiVoiceConfig;
  readonly fetchImpl?: FetchLike;
}

export interface VoiceFollowUpOutput {
  readonly intent: VoiceAgentFollowUpIntent;
  readonly userReplyTranscript: string;
  readonly updatedDraft: ParsedVoiceCommand;
  readonly agentMessage: string;
  readonly engine: "GEMINI" | "DETERMINISTIC";
}

function applyPatchToDraft(
  current: ParsedVoiceCommand,
  patch: z.infer<typeof geminiFollowUpSchema>["patch"],
  ambiguities: readonly VoiceAmbiguity[],
  catalog: GeminiVoiceCatalog
): ParsedVoiceCommand {
  const validAccIds = new Set(catalog.accounts.map((a) => a.id));
  const validCardIds = new Set(catalog.cards.map((c) => c.id));
  const validCatIds = new Set(catalog.categories.map((c) => c.id));

  const operationType = patch.operationType !== undefined ? patch.operationType : current.operationType;
  const amountCents = patch.amountCents !== undefined ? patch.amountCents : current.amountCents;
  const currency = patch.currency ?? current.currency;

  let sourceAccountId =
    patch.sourceAccountId !== undefined
      ? patch.sourceAccountId && validAccIds.has(patch.sourceAccountId)
        ? patch.sourceAccountId
        : null
      : current.sourceAccountId;
  let sourceCardId =
    patch.sourceCardId !== undefined
      ? patch.sourceCardId && validCardIds.has(patch.sourceCardId)
        ? patch.sourceCardId
        : null
      : current.sourceCardId;
  let destinationAccountId =
    patch.destinationAccountId !== undefined
      ? patch.destinationAccountId && validAccIds.has(patch.destinationAccountId)
        ? patch.destinationAccountId
        : null
      : current.destinationAccountId;
  let destinationCardId =
    patch.destinationCardId !== undefined
      ? patch.destinationCardId && validCardIds.has(patch.destinationCardId)
        ? patch.destinationCardId
        : null
      : current.destinationCardId;

  // If patch explicitly set sourceCardId, clear sourceAccountId (and vice versa)
  if (patch.sourceCardId && validCardIds.has(patch.sourceCardId)) {
    sourceAccountId = null;
  } else if (patch.sourceAccountId && validAccIds.has(patch.sourceAccountId)) {
    sourceCardId = null;
  }
  if (patch.destinationCardId && validCardIds.has(patch.destinationCardId)) {
    destinationAccountId = null;
  } else if (patch.destinationAccountId && validAccIds.has(patch.destinationAccountId)) {
    destinationCardId = null;
  }

  const categoryId =
    patch.categoryId !== undefined
      ? patch.categoryId && validCatIds.has(patch.categoryId)
        ? patch.categoryId
        : null
      : current.categoryId;

  const date =
    patch.date && isValidCalendarDate(patch.date) ? patch.date : current.date;
  const description =
    patch.description && patch.description.trim().length > 0
      ? patch.description.trim()
      : current.description;
  const isPlannedSuggestion =
    patch.isPlannedSuggestion !== undefined
      ? patch.isPlannedSuggestion
      : current.isPlannedSuggestion;

  const missingFields = computeMissingFields({
    operationType,
    amountCents,
    sourceAccountId,
    sourceCardId,
    destinationAccountId,
    destinationCardId,
    categoryId,
  });

  const cleanAmbiguities = ambiguities.filter((a) => a.options.length > 0);
  const overall = missingFields.length === 0 && cleanAmbiguities.length === 0 ? 0.96 : 0.72;
  const thresholds = catalog.confidenceThresholds ?? DEFAULT_CONFIDENCE_THRESHOLDS;

  return {
    ...current,
    operationType,
    amountCents,
    currency,
    sourceAccountId,
    sourceCardId,
    destinationAccountId,
    destinationCardId,
    categoryId,
    date,
    description,
    isPlannedSuggestion,
    missingFields,
    ambiguities: cleanAmbiguities,
    overallConfidence: overall,
    confidenceLevel: classifyConfidence(overall, thresholds),
  };
}

export async function processVoiceFollowUpWithGemini(
  input: VoiceFollowUpInput
): Promise<VoiceFollowUpOutput> {
  const cfg = input.config ?? getGeminiConfig();
  if (!cfg.apiKey) {
    throw new Error("GEMINI_API_KEY no configurada");
  }

  const systemPrompt = `Eres Moni, un agente de voz financiero amable que está confirmando un borrador de movimiento con el usuario ANTES de guardarlo.
El usuario respondió a tu pregunta "¿Los datos están correctos o quieres modificar algo?".

Determina la intención exacta ("intent"):
- "CONFIRM": el usuario confirma explícitamente que todo está bien y quiere guardar ("sí", "correcto", "guárdalo", "confirma", "dale", "perfecto"). IMPORTANTE: solo usa CONFIRM si NO faltan datos obligatorios en el borrador resultante.
- "MODIFY": el usuario corrige o completa uno o más campos ("usa la tarjeta FIC1", "cambia el monto a 600", "fue ayer", "en efectivo", "pon categoría restaurantes", "guárdalo como proyectado"). Devuelve SOLO los campos cambiados en "patch".
- "CANCEL": el usuario quiere cancelar o descartar ("cancela", "no lo guardes", "descarta").
- "CLARIFY": el usuario dio una respuesta ambigua o faltan datos obligatorios para poder confirmar.

Devuelve ÚNICAMENTE un JSON válido:
{
  "userReplyTranscript": "lo que dijo el usuario",
  "intent": "CONFIRM" | "MODIFY" | "CANCEL" | "CLARIFY",
  "patch": {
    "operationType"?: "GASTO"|"INGRESO"|"PAGO_TARJETA"|"TRANSFERENCIA"|null,
    "amountCents"?: number|null,
    "currency"?: "HNL"|"USD",
    "sourceAccountId"?: string|null,
    "sourceCardId"?: string|null,
    "destinationAccountId"?: string|null,
    "destinationCardId"?: string|null,
    "categoryId"?: string|null,
    "date"?: "YYYY-MM-DD",
    "description"?: string,
    "isPlannedSuggestion"?: boolean
  },
  "ambiguities": [{ "field": "operationType"|"source"|"destination"|"currency", "message": string, "options": [{ "value": string, "label": string }] }],
  "agentMessage": "respuesta natural y breve (1-2 frases) para leerle al usuario"
}`;

  const draftSummary = JSON.stringify({
    operationType: input.currentDraft.operationType,
    amountCents: input.currentDraft.amountCents,
    currency: input.currentDraft.currency,
    sourceAccountId: input.currentDraft.sourceAccountId,
    sourceCardId: input.currentDraft.sourceCardId,
    destinationAccountId: input.currentDraft.destinationAccountId,
    destinationCardId: input.currentDraft.destinationCardId,
    categoryId: input.currentDraft.categoryId,
    date: input.currentDraft.date,
    description: input.currentDraft.description,
    isPlannedSuggestion: input.currentDraft.isPlannedSuggestion,
    missingFields: input.currentDraft.missingFields,
    ambiguities: input.currentDraft.ambiguities,
  });

  const parts: Array<
    | { readonly text: string }
    | { readonly inline_data: { readonly mime_type: string; readonly data: string } }
  > = [];

  if (input.audioBase64 && input.audioMimeType) {
    parts.push({
      inline_data: {
        mime_type: input.audioMimeType,
        data: input.audioBase64,
      },
    });
    parts.push({
      text: `${buildCatalogPromptSection(input.catalog)}\n\nBorrador actual: ${draftSummary}\n\nEscucha la respuesta del usuario y devuelve el JSON de seguimiento.`,
    });
  } else {
    parts.push({
      text: `${buildCatalogPromptSection(input.catalog)}\n\nBorrador actual: ${draftSummary}\n\nRespuesta del usuario: "${input.replyText ?? ""}"\n\nDevuelve el JSON de seguimiento.`,
    });
  }

  const payload = await callGeminiWithRetryAndFallback({
    apiKey: cfg.apiKey,
    primaryModel: cfg.model,
    fetchImpl: input.fetchImpl,
    body: {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    },
  });

  const rawText = payload.candidates?.[0]?.content?.parts?.find((p) => typeof p.text === "string")?.text;
  if (!rawText) {
    throw new Error("Gemini no devolvió respuesta de seguimiento.");
  }

  const validated = geminiFollowUpSchema.safeParse(JSON.parse(stripJsonCodeFences(rawText)));
  if (!validated.success) {
    throw new Error("Formato de seguimiento de Gemini inválido.");
  }

  const updatedDraft = applyPatchToDraft(
    input.currentDraft,
    validated.data.patch,
    validated.data.ambiguities,
    input.catalog
  );

  // Guardrail: never allow CONFIRM if mandatory fields are still missing!
  let finalIntent: VoiceAgentFollowUpIntent = validated.data.intent;
  let finalMessage = validated.data.agentMessage.trim();
  if (finalIntent === "CONFIRM" && updatedDraft.missingFields.length > 0) {
    finalIntent = "CLARIFY";
    finalMessage = buildVoiceAgentMessage(updatedDraft, {
      accounts: input.catalog.accounts,
      cards: input.catalog.cards,
      categories: input.catalog.categories,
      today: input.catalog.today,
    });
  }

  return {
    intent: finalIntent,
    userReplyTranscript: validated.data.userReplyTranscript || input.replyText || "",
    updatedDraft,
    agentMessage: finalMessage,
    engine: "GEMINI",
  };
}

/**
 * Zero-API-key deterministic follow-up handler so conversational confirmation & edits
 * work reliably even without GEMINI_API_KEY configured.
 */
export function processVoiceFollowUpDeterministic(params: {
  readonly currentDraft: ParsedVoiceCommand;
  readonly replyText: string;
  readonly catalog: GeminiVoiceCatalog;
}): VoiceFollowUpOutput {
  const reply = params.replyText.trim();
  const hasMissing = params.currentDraft.missingFields.length > 0;
  const intent = classifyFollowUpIntentDeterministic(reply, hasMissing);

  if (intent === "CANCEL") {
    return {
      intent: "CANCEL",
      userReplyTranscript: reply,
      updatedDraft: params.currentDraft,
      agentMessage: "Entendido, descarté el borrador sin guardar cambios.",
      engine: "DETERMINISTIC",
    };
  }

  if (intent === "CONFIRM") {
    return {
      intent: "CONFIRM",
      userReplyTranscript: reply,
      updatedDraft: params.currentDraft,
      agentMessage: "Perfecto, guardando tu movimiento ahora mismo.",
      engine: "DETERMINISTIC",
    };
  }

  if (intent === "CLARIFY") {
    const msg = buildVoiceAgentMessage(params.currentDraft, {
      accounts: params.catalog.accounts,
      cards: params.catalog.cards,
      categories: params.catalog.categories,
      today: params.catalog.today,
    });
    return {
      intent: "CLARIFY",
      userReplyTranscript: reply,
      updatedDraft: params.currentDraft,
      agentMessage: msg,
      engine: "DETERMINISTIC",
    };
  }

  // MODIFY: extract any changed fields from the reply using the deterministic parser
  const parsedReply = parseSpanishVoiceCommand({
    transcript: reply,
    today: params.catalog.today,
    accounts: params.catalog.accounts,
    cards: params.catalog.cards,
    categories: params.catalog.categories,
    defaultCurrency: params.currentDraft.currency,
  });

  const patch: z.infer<typeof geminiFollowUpSchema>["patch"] = {};
  if (parsedReply.amountCents !== null) patch.amountCents = parsedReply.amountCents;
  if (!parsedReply.currencyInferred) patch.currency = parsedReply.currency;
  if (parsedReply.dateExplicit) patch.date = parsedReply.date;
  if (parsedReply.operationType) patch.operationType = parsedReply.operationType;
  if (parsedReply.categoryId) patch.categoryId = parsedReply.categoryId;
  if (/\bproyectad[oa]\b/i.test(reply)) patch.isPlannedSuggestion = true;

  const entityMatch = matchAccountsAndCards(reply, params.catalog.accounts, params.catalog.cards);
  const pickedEntity = entityMatch.source.best ?? entityMatch.destination.best;
  const followUpAmbiguities = [...parsedReply.ambiguities];

  if (pickedEntity && !entityMatch.source.ambiguous) {
    if (pickedEntity.kind === "CARD") {
      if (params.currentDraft.operationType === "PAGO_TARJETA") {
        patch.destinationCardId = pickedEntity.id;
      } else {
        patch.sourceCardId = pickedEntity.id;
      }
    } else if (pickedEntity.kind === "ACCOUNT") {
      if (params.currentDraft.operationType === "INGRESO") {
        patch.destinationAccountId = pickedEntity.id;
      } else {
        patch.sourceAccountId = pickedEntity.id;
      }
    }
  } else if (entityMatch.source.ambiguous) {
    followUpAmbiguities.push({
      field: "source",
      message: "Hay más de una cuenta o tarjeta posible. Elige la correcta.",
      options: entityMatch.source.candidates.map((c) => ({
        value: `${c.kind}:${c.id}`,
        label: `${c.kind === "CARD" ? "Tarjeta" : "Cuenta"} ${c.name}`,
      })),
    });
  }

  const updated = applyPatchToDraft(
    params.currentDraft,
    patch,
    followUpAmbiguities,
    params.catalog
  );
  const msg = buildVoiceAgentMessage(updated, {
    accounts: params.catalog.accounts,
    cards: params.catalog.cards,
    categories: params.catalog.categories,
    today: params.catalog.today,
  });

  return {
    intent: "MODIFY",
    userReplyTranscript: reply,
    updatedDraft: updated,
    agentMessage: `Actualicé el borrador. ${msg}`,
    engine: "DETERMINISTIC",
  };
}

// --- GEMINI NATURAL VOICE (TTS) ---

export function parseSampleRateFromMime(mimeType: string): number {
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match?.[1]) {
    const rate = Number(match[1]);
    if (Number.isInteger(rate) && rate >= 8000 && rate <= 96000) return rate;
  }
  return 24000;
}

/**
 * Wraps raw signed 16-bit little-endian PCM bytes with a standard 44-byte RIFF/WAV header.
 */
export function pcmToWavBuffer(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const headerLength = 44;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const wav = Buffer.alloc(headerLength + pcmBuffer.length);

  wav.write("RIFF", 0, "ascii");
  wav.writeUInt32LE(36 + pcmBuffer.length, 4);
  wav.write("WAVE", 8, "ascii");
  wav.write("fmt ", 12, "ascii");
  wav.writeUInt32LE(16, 16); // PCM subchunk size
  wav.writeUInt16LE(1, 20); // AudioFormat 1 = PCM
  wav.writeUInt16LE(numChannels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(byteRate, 28);
  wav.writeUInt16LE(blockAlign, 32);
  wav.writeUInt16LE(bitsPerSample, 34);
  wav.write("data", 36, "ascii");
  wav.writeUInt32LE(pcmBuffer.length, 40);

  pcmBuffer.copy(wav, headerLength);
  return wav;
}

export async function synthesizeSpeechWithGemini(
  text: string,
  options?: { readonly config?: GeminiVoiceConfig; readonly fetchImpl?: FetchLike }
): Promise<{ readonly audioBuffer: Buffer; readonly mimeType: string }> {
  const cfg = options?.config ?? getGeminiConfig();
  if (!cfg.apiKey) {
    throw new Error("GEMINI_API_KEY no configurada");
  }

  const cleanedText = text.trim().slice(0, 600);
  if (!cleanedText) {
    throw new Error("Texto vacío para síntesis de voz.");
  }

  const doFetch = options?.fetchImpl ?? fetch;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.ttsModel)}:generateContent`;

  const response = await doFetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": cfg.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `Lee de forma natural, amable y clara en español latinoamericano (Honduras), sin agregar palabras extras:\n${cleanedText}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: cfg.ttsVoice,
            },
          },
        },
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`Gemini TTS HTTP ${response.status}: ${errBody.slice(0, 200)}`);
  }

  const payload = (await response.json()) as GeminiGenerateContentResponse;
  const audioPart = payload.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  const base64Audio = audioPart?.inlineData?.data;
  const rawMime = audioPart?.inlineData?.mimeType ?? "audio/L16;codec=pcm;rate=24000";

  if (!base64Audio) {
    throw new Error("Gemini TTS no devolvió datos de audio.");
  }

  const rawBuffer = Buffer.from(base64Audio, "base64");
  const lowerMime = rawMime.toLowerCase();

  if (lowerMime.includes("l16") || lowerMime.includes("pcm")) {
    const sampleRate = parseSampleRateFromMime(rawMime);
    return {
      audioBuffer: pcmToWavBuffer(rawBuffer, sampleRate, 1, 16),
      mimeType: "audio/wav",
    };
  }

  return {
    audioBuffer: rawBuffer,
    mimeType: rawMime,
  };
}
