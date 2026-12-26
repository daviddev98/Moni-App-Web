import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isGeminiConfigured,
  synthesizeSpeechWithGemini,
} from "@/infrastructure/voice/gemini-voice-service";

export const dynamic = "force-dynamic";

const speakSchema = z.object({
  text: z.string().trim().min(1).max(600),
});

export async function POST(request: NextRequest) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      { ok: false, fallbackToBrowserTts: true, reason: "GEMINI_API_KEY no configurada" },
      { status: 503 }
    );
  }

  try {
    const body: unknown = await request.json();
    const parsed = speakSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Texto inválido." }, { status: 400 });
    }

    const { audioBuffer, mimeType } = await synthesizeSpeechWithGemini(parsed.data.text);
    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Error de síntesis";
    return NextResponse.json(
      { ok: false, fallbackToBrowserTts: true, reason },
      { status: 503 }
    );
  }
}
