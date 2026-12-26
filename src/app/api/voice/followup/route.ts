import { NextRequest, NextResponse } from "next/server";
import type { ParsedVoiceCommand } from "@/domain/voice/voice-command";
import { getMoniDeps } from "@/infrastructure/db/prisma-repositories";
import {
  isGeminiConfigured,
  processVoiceFollowUpDeterministic,
  processVoiceFollowUpWithGemini,
} from "@/infrastructure/voice/gemini-voice-service";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audioField = formData.get("audio");
    const replyField = formData.get("replyText");
    const draftJsonField = formData.get("currentDraftJson");

    if (typeof draftJsonField !== "string" || !draftJsonField.trim()) {
      return NextResponse.json({ ok: false, error: "Falta el borrador actual." }, { status: 400 });
    }

    const currentDraft = JSON.parse(draftJsonField) as ParsedVoiceCommand;
    const replyText = typeof replyField === "string" ? replyField.trim() : "";

    let audioBase64: string | undefined;
    let audioMimeType: string | undefined;

    if (audioField instanceof File && audioField.size > 0) {
      const buf = Buffer.from(await audioField.arrayBuffer());
      audioBase64 = buf.toString("base64");
      audioMimeType = (audioField.type || "audio/webm").split(";")[0]?.trim() || "audio/webm";
    }

    if (!audioBase64 && !replyText) {
      return NextResponse.json(
        { ok: false, error: "Envía una respuesta de voz o texto para el agente." },
        { status: 400 }
      );
    }

    const deps = getMoniDeps();
    const [accounts, cards, categories, settings] = await Promise.all([
      deps.accounts.list({ includeArchived: false }),
      deps.cards.list({ includeArchived: false }),
      deps.categories.list(),
      deps.settings.getSettings(),
    ]);

    const catalog = {
      today: deps.clock.today(),
      defaultCurrency: settings.defaultCurrency,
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

    if (isGeminiConfigured()) {
      try {
        const res = await processVoiceFollowUpWithGemini({
          currentDraft,
          audioBase64,
          audioMimeType,
          replyText: replyText || undefined,
          catalog,
        });
        return NextResponse.json({ ok: true, ...res });
      } catch (err) {
        if (!replyText) {
          const msg = err instanceof Error ? err.message : "Error de Gemini";
          return NextResponse.json(
            { ok: false, error: `No se pudo procesar tu respuesta con Gemini (${msg}).` },
            { status: 502 }
          );
        }
      }
    }

    if (!replyText) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Configura GEMINI_API_KEY en .env para responder con audio grabado, o escribe tu respuesta al agente.",
        },
        { status: 503 }
      );
    }

    const fallback = processVoiceFollowUpDeterministic({
      currentDraft,
      replyText,
      catalog,
    });
    return NextResponse.json({ ok: true, ...fallback });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Error al procesar seguimiento";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
