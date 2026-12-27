import { NextResponse } from "next/server";
import {
  getElevenLabsConfig,
  isElevenLabsConfigured,
} from "@/infrastructure/voice/elevenlabs-tts-service";
import { getGeminiConfig } from "@/infrastructure/voice/gemini-voice-service";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = getGeminiConfig();
  const elConfigured = isElevenLabsConfigured();
  const elCfg = getElevenLabsConfig();
  return NextResponse.json({
    geminiConfigured: cfg.apiKey !== null,
    elevenLabsConfigured: elConfigured,
    ttsProvider: elConfigured ? "elevenlabs" : cfg.apiKey !== null ? "gemini" : "browser",
    model: cfg.model,
    ttsModel: elConfigured ? elCfg.modelId : cfg.ttsModel,
    ttsVoice: elConfigured ? elCfg.voiceId : cfg.ttsVoice,
  });
}
