import { describe, expect, it } from "vitest";
import {
  parseSampleRateFromMime,
  pcmToWavBuffer,
  processVoiceFollowUpDeterministic,
  processVoiceFollowUpWithGemini,
  synthesizeSpeechWithGemini,
  transcribeAndParseWithGemini,
  type GeminiVoiceCatalog,
} from "./gemini-voice-service";

const catalog: GeminiVoiceCatalog = {
  today: "2026-12-26",
  defaultCurrency: "HNL",
  accounts: [
    { id: "acc-bp", name: "Banpaís", currency: "HNL", aliases: ["bp", "banpais"] },
    { id: "acc-efe", name: "Efectivo", currency: "HNL", aliases: ["efectivo", "efe"] },
  ],
  cards: [
    { id: "card-fic1", name: "FIC1", bank: "Ficohsa", description: "Visa", aliases: ["fic1"] },
    { id: "card-fic2", name: "FIC2", bank: "Ficohsa", description: "Mastercard", aliases: ["fic2"] },
  ],
  categories: [
    { id: "cat-comb", name: "Combustible/Transporte", kind: "GASTO", keywords: ["gasolina"] },
    { id: "cat-otros", name: "Otros", kind: "GASTO", keywords: [] },
  ],
};

const fakeConfig = {
  apiKey: "test-key",
  model: "gemini-2.5-flash",
  ttsModel: "gemini-2.5-flash-preview-tts",
  ttsVoice: "Aoede",
};

describe("gemini-voice-service", () => {
  it("parsea audio/texto con Gemini, sanea IDs inexistentes y devuelve mensaje del agente", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      transcript: "Acabo de gastar 500 lempiras en gasolina en la tarjeta de Ficohsa",
                      operationType: "GASTO",
                      amountCents: 50000,
                      currency: "HNL",
                      currencyInferred: false,
                      sourceAccountId: "id-inventado-por-llm", // debe sanearse a null!
                      sourceCardId: null,
                      destinationAccountId: null,
                      destinationCardId: null,
                      categoryId: "cat-comb",
                      date: "2026-12-26",
                      dateExplicit: false,
                      description: "Gasolina",
                      isPlannedSuggestion: false,
                      overallConfidence: 0.85,
                      ambiguities: [
                        {
                          field: "source",
                          message: "Tienes dos tarjetas de Ficohsa",
                          options: [
                            { value: "CARD:card-fic1", label: "Tarjeta FIC1" },
                            { value: "CARD:card-fic2", label: "Tarjeta FIC2" },
                          ],
                        },
                      ],
                      warnings: [],
                      agentMessage:
                        "Entendí un gasto de L 500.00 en gasolina para hoy, pero tienes FIC1 y FIC2 en Ficohsa. ¿Cuál tarjeta usamos?",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );

    const res = await transcribeAndParseWithGemini({
      audioBase64: Buffer.from("fake-audio").toString("base64"),
      audioMimeType: "audio/webm",
      catalog,
      config: fakeConfig,
      fetchImpl: mockFetch,
    });

    expect(res.draft.parserSource).toBe("LLM");
    expect(res.draft.amountCents).toBe(50000);
    expect(res.draft.sourceAccountId).toBeNull(); // ID alucinado saneado!
    expect(res.draft.categoryId).toBe("cat-comb");
    expect(res.draft.missingFields).toContain("source");
    expect(res.draft.ambiguities).toHaveLength(1);
    expect(res.agentMessage).toContain("FIC1");
  });

  it("procesa seguimiento conversacional con Gemini (MODIFY y bloqueo de CONFIRM si faltan campos)", async () => {
    const initialDraft = (
      await transcribeAndParseWithGemini({
        transcript: "Acabo de gastar 500 en gasolina",
        catalog,
        config: fakeConfig,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          transcript: "Acabo de gastar 500 en gasolina",
                          operationType: "GASTO",
                          amountCents: 50000,
                          currency: "HNL",
                          currencyInferred: true,
                          sourceAccountId: null,
                          sourceCardId: null,
                          destinationAccountId: null,
                          destinationCardId: null,
                          categoryId: "cat-comb",
                          date: "2026-12-26",
                          dateExplicit: false,
                          description: "Gasolina",
                          isPlannedSuggestion: false,
                          overallConfidence: 0.7,
                          ambiguities: [],
                          warnings: [],
                          agentMessage: "¿Con qué tarjeta o cuenta pagaste?",
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 }
          ),
      })
    ).draft;

    // 1. Si Gemini dice CONFIRM pero todavía falta source -> guardrail cambia a CLARIFY!
    const blockedConfirm = await processVoiceFollowUpWithGemini({
      currentDraft: initialDraft,
      replyText: "Sí, guarda",
      catalog,
      config: fakeConfig,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        userReplyTranscript: "Sí, guarda",
                        intent: "CONFIRM",
                        patch: {},
                        ambiguities: [],
                        agentMessage: "Guardando...",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        ),
    });
    expect(blockedConfirm.intent).toBe("CLARIFY");

    // 2. MODIFY asignando tarjeta FIC1
    const modified = await processVoiceFollowUpWithGemini({
      currentDraft: initialDraft,
      replyText: "Usa la tarjeta FIC1",
      catalog,
      config: fakeConfig,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        userReplyTranscript: "Usa la tarjeta FIC1",
                        intent: "MODIFY",
                        patch: { sourceCardId: "card-fic1" },
                        ambiguities: [],
                        agentMessage:
                          "Listo, asigné la tarjeta FIC1. ¿Lo guardamos así o cambias algo más?",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        ),
    });
    expect(modified.intent).toBe("MODIFY");
    expect(modified.updatedDraft.sourceCardId).toBe("card-fic1");
    expect(modified.updatedDraft.missingFields).toEqual([]);

    // 3. Fallback determinístico para seguimiento sin API key
    const detMod = processVoiceFollowUpDeterministic({
      currentDraft: initialDraft,
      replyText: "Usa la tarjeta FIC1 y cambia a 650 lempiras",
      catalog,
    });
    expect(detMod.intent).toBe("MODIFY");
    expect(detMod.updatedDraft.sourceCardId).toBe("card-fic1");
    expect(detMod.updatedDraft.amountCents).toBe(65000);
  });

  it("envuelve PCM de Gemini TTS en cabecera WAV RIFF de 44 bytes válida", async () => {
    expect(parseSampleRateFromMime("audio/L16;codec=pcm;rate=24000")).toBe(24000);
    expect(parseSampleRateFromMime("audio/pcm;rate=16000")).toBe(16000);

    const pcm = Buffer.alloc(16, 0x01);
    const wav = pcmToWavBuffer(pcm, 24000);
    expect(wav.length).toBe(44 + 16);
    expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wav.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(wav.readUInt32LE(24)).toBe(24000);

    const ttsRes = await synthesizeSpeechWithGemini("Hola, tus datos están completos.", {
      config: fakeConfig,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "audio/L16;codec=pcm;rate=24000",
                        data: pcm.toString("base64"),
                      },
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200 }
        ),
    });
    expect(ttsRes.mimeType).toBe("audio/wav");
    expect(ttsRes.audioBuffer.subarray(0, 4).toString("ascii")).toBe("RIFF");
  });

  it("reintenta automáticamente ante HTTP 503 y hace fallback a otro modelo Gemini", async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      calledUrls.push(url);
      if (url.includes("gemini-2.5-flash:")) {
        return new Response(
          JSON.stringify({ error: { code: 503, message: "high demand", status: "UNAVAILABLE" } }),
          { status: 503 }
        );
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      transcript: "Gasté 200 en café",
                      operationType: "GASTO",
                      amountCents: 20000,
                      currency: "HNL",
                      currencyInferred: true,
                      sourceAccountId: "acc-efe",
                      sourceCardId: null,
                      destinationAccountId: null,
                      destinationCardId: null,
                      categoryId: "cat-otros",
                      date: "2026-12-26",
                      dateExplicit: false,
                      description: "Café",
                      isPlannedSuggestion: false,
                      overallConfidence: 0.9,
                      ambiguities: [],
                      warnings: [],
                      agentMessage: "Entendí un gasto de L.200.00 en café.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );
    };

    const res = await transcribeAndParseWithGemini({
      transcript: "Gasté 200 en café",
      catalog,
      config: fakeConfig,
      fetchImpl: mockFetch,
    });

    expect(res.draft.amountCents).toBe(20000);
    expect(calledUrls.some((u) => u.includes("gemini-2.5-flash:"))).toBe(true);
    expect(calledUrls.some((u) => u.includes("gemini-2.5-flash-lite:"))).toBe(true);
  });
});
