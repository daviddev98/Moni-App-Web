import { NextResponse } from "next/server";
import { getGeminiConfig } from "@/infrastructure/voice/gemini-voice-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getGeminiConfig();
  return NextResponse.json({
    geminiConfigured: cfg.apiKey !== null,
    model: cfg.model,
    ttsModel: cfg.ttsModel,
    ttsVoice: cfg.ttsVoice,
  });
}
