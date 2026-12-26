import { NextRequest, NextResponse } from "next/server";
import { buildVoiceAgentMessage } from "@/domain/voice/voice-agent-message";
import { parseSpanishVoiceCommand } from "@/domain/voice/voice-command";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";
import {
  isGeminiConfigured,
  transcribeAndParseWithGemini,
} from "@/infrastructure/voice/gemini-voice-service";

export const dynamic = "force-dynamic";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

async function loadVoiceCatalog() {
  const deps = getMoniDeps();
  const [accounts, cards, categories, settings] = await Promise.all([
    deps.accounts.list({ includeArchived: false }),
    deps.cards.list({ includeArchived: false }),
    deps.categories.list(),
    deps.settings.getSettings(),
  ]);

  return {
    today: deps.clock.today(),
    defaultCurrency: settings.defaultCurrency,
    fuzzyThreshold: settings.voiceFuzzyThreshold,
    confidenceThresholds: {
      high: settings.voiceHighConfidence,
      medium: settings.voiceMediumConfidence,
    },
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      aliases: a.aliases,
    })),
    cards: cards.map((c) => ({
      id: c.id,
      name: c.name,
      bank: c.bank,
      description: c.description,
      aliases: c.aliases,
    })),
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      keywords: c.keywords,
    })),
  };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audioField = formData.get("audio");
    const transcriptField = formData.get("transcript");
    const transcriptText = typeof transcriptField === "string" ? transcriptField.trim() : "";

    let audioBase64: string | undefined;
    let audioMimeType: string | undefined;

    if (audioField instanceof File && audioField.size > 0) {
      if (audioField.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { ok: false, error: "El audio es demasiado largo (máximo 10 MB)." },
          { status: 400 }
        );
      }
      const buf = Buffer.from(await audioField.arrayBuffer());
      audioBase64 = buf.toString("base64");
      // Strip codec suffixes like "audio/webm;codecs=opus" -> "audio/webm"
      audioMimeType = (audioField.type || "audio/webm").split(";")[0]?.trim() || "audio/webm";
    }

    if (!audioBase64 && !transcriptText) {
      return NextResponse.json(
        { ok: false, error: "Envía un audio grabado o un texto para interpretar." },
        { status: 400 }
      );
    }

    const catalog = await loadVoiceCatalog();

    if (isGeminiConfigured()) {
      try {
        const geminiRes = await transcribeAndParseWithGemini({
          audioBase64,
          audioMimeType,
          transcript: transcriptText || undefined,
          catalog,
        });
        return NextResponse.json({
          ok: true,
          draft: geminiRes.draft,
          agentMessage: geminiRes.agentMessage,
          engine: "GEMINI" as const,
          fallbackNotice: null,
        });
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Error de Gemini";
        if (!transcriptText) {
          return NextResponse.json(
            {
              ok: false,
              error: `No se pudo transcribir con Gemini (${errMsg}). Verifica tu GEMINI_API_KEY o usa Modo texto.`,
            },
            { status: 502 }
          );
        }
        // Text input can gracefully fall back to deterministic parser!
        const fallbackDraft = parseSpanishVoiceCommand({
          transcript: transcriptText,
          today: catalog.today,
          accounts: catalog.accounts,
          cards: catalog.cards,
          categories: catalog.categories,
          defaultCurrency: catalog.defaultCurrency,
          fuzzyThreshold: catalog.fuzzyThreshold,
          confidenceThresholds: catalog.confidenceThresholds,
        });
        const agentMessage = buildVoiceAgentMessage(fallbackDraft, catalog);
        return NextResponse.json({
          ok: true,
          draft: fallbackDraft,
          agentMessage,
          engine: "DETERMINISTIC" as const,
          fallbackNotice: `Gemini no respondió (${errMsg}); se usó el parser determinístico local.`,
        });
      }
    }

    // Gemini not configured
    if (!transcriptText) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "GEMINI_API_KEY no está configurada en .env para transcribir audio con Gemini. Agrégala y reinicia el servidor, o usa el reconocimiento del navegador / Modo texto.",
        },
        { status: 503 }
      );
    }

    const draft = parseSpanishVoiceCommand({
      transcript: transcriptText,
      today: catalog.today,
      accounts: catalog.accounts,
      cards: catalog.cards,
      categories: catalog.categories,
      defaultCurrency: catalog.defaultCurrency,
      fuzzyThreshold: catalog.fuzzyThreshold,
      confidenceThresholds: catalog.confidenceThresholds,
    });
    const agentMessage = buildVoiceAgentMessage(draft, catalog);

    return NextResponse.json({
      ok: true,
      draft,
      agentMessage,
      engine: "DETERMINISTIC" as const,
      fallbackNotice: null,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Error interno al procesar dictado";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
