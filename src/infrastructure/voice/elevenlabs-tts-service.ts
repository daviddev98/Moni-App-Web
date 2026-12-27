export interface ElevenLabsConfig {
  readonly apiKey: string;
  readonly voiceId: string;
  readonly modelId: string;
}

const DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL"; // Sarah — fluent multilingual voice
const DEFAULT_MODEL_ID = "eleven_flash_v2_5";

export function isElevenLabsConfigured(): boolean {
  return Boolean(process.env.ELEVENLABS_API_KEY?.trim());
}

export function getElevenLabsConfig(): ElevenLabsConfig {
  return {
    apiKey: process.env.ELEVENLABS_API_KEY?.trim() ?? "",
    voiceId: process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID,
    modelId: process.env.ELEVENLABS_MODEL_ID?.trim() || DEFAULT_MODEL_ID,
  };
}

/**
 * Streams natural, low-latency Spanish speech from ElevenLabs Flash v2.5.
 */
export async function synthesizeSpeechWithElevenLabs(
  text: string
): Promise<{ readonly body: ReadableStream<Uint8Array>; readonly mimeType: string }> {
  const cfg = getElevenLabsConfig();
  if (!cfg.apiKey) {
    throw new Error("ELEVENLABS_API_KEY no configurada");
  }

  const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
    cfg.voiceId
  )}/stream?output_format=mp3_44100_128`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "xi-api-key": cfg.apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: cfg.modelId,
      language_code: "es",
      voice_settings: {
        stability: 0.48,
        similarity_boost: 0.78,
        style: 0.15,
        use_speaker_boost: true,
      },
    }),
  });

  if (!response.ok || !response.body) {
    const errText = await response.text().catch(() => "");
    throw new Error(`ElevenLabs TTS (${response.status}): ${errText.slice(0, 160)}`);
  }

  return {
    body: response.body,
    mimeType: response.headers.get("content-type") ?? "audio/mpeg",
  };
}
