import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  isElevenLabsConfigured,
  synthesizeSpeechWithElevenLabs,
} from "@/infrastructure/voice/elevenlabs-tts-service";
import {
  isGeminiConfigured,
  synthesizeSpeechWithGemini,
} from "@/infrastructure/voice/gemini-voice-service";

export const dynamic = "force-dynamic";

const speakSchema = z.object({
  text: z.string().trim().min(1).max(600),
});

export async function POST(request: NextRequest) {
  let text: string;
  try {
    const body: unknown = await request.json();
    const parsed = speakSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Texto inválido." }, { status: 400 });
    }
    text = parsed.data.text;
  } catch {
    return NextResponse.json({ ok: false, error: "JSON inválido." }, { status: 400 });
  }

  let lastReason = "Sin proveedor TTS configurado";

  // 1. Primary: ElevenLabs Flash v2.5 (low-latency natural Spanish streaming)
  if (isElevenLabsConfigured()) {
    try {
      const { body, mimeType } = await synthesizeSpeechWithElevenLabs(text);
      return new NextResponse(body, {
        status: 200,
        headers: {
          "Content-Type": mimeType,
          "Cache-Control": "no-store",
          "X-Voice-Provider": "elevenlabs",
        },
      });
    } catch (error) {
      lastReason = error instanceof Error ? error.message : "Error en ElevenLabs TTS";
    }
  }

  // 2. Fallback: Gemini TTS
  if (isGeminiConfigured()) {
    try {
      const { audioBuffer, mimeType } = await synthesizeSpeechWithGemini(text);
      return new NextResponse(new Uint8Array(audioBuffer), {
        status: 200,
        headers: {
          "Content-Type": mimeType,
          "Cache-Control": "no-store",
          "X-Voice-Provider": "gemini",
        },
      });
    } catch (error) {
      lastReason = error instanceof Error ? error.message : "Error de síntesis en Gemini";
    }
  }

  // 3. Client fallback: browser Web Speech Synthesis
  return NextResponse.json(
    { ok: false, fallbackToBrowserTts: true, reason: lastReason },
    { status: 503 }
  );
}
