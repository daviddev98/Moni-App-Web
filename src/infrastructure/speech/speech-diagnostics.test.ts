import { describe, expect, it } from "vitest";
import {
  buildLocaleChain,
  diagnoseSpeechError,
  shouldRetryWithNextLocale,
  SPEECH_LOCALE_CHAIN,
} from "./speech-diagnostics";

describe("speech-diagnostics", () => {
  it("reintenta la cadena de idiomas en language-not-supported y en network hasta agotar idiomas", () => {
    expect(shouldRetryWithNextLocale("language-not-supported", 0, SPEECH_LOCALE_CHAIN)).toBe(true);
    expect(shouldRetryWithNextLocale("network", 0, SPEECH_LOCALE_CHAIN)).toBe(true);
    expect(shouldRetryWithNextLocale("network", 2, SPEECH_LOCALE_CHAIN)).toBe(true);
    expect(shouldRetryWithNextLocale("network", 3, SPEECH_LOCALE_CHAIN)).toBe(false);
    expect(shouldRetryWithNextLocale("not-allowed", 0, SPEECH_LOCALE_CHAIN)).toBe(false);
    expect(shouldRetryWithNextLocale("no-speech", 0, SPEECH_LOCALE_CHAIN)).toBe(false);
  });

  it("construye cadena priorizando el idioma seleccionado por el usuario", () => {
    expect(buildLocaleChain("auto")).toEqual(["es-HN", "es-MX", "es-419", "es-ES"]);
    expect(buildLocaleChain("es-ES")).toEqual(["es-ES", "es-HN", "es-MX", "es-419"]);
  });

  it("diagnostica causas reales de error de red (HTTP inseguro, sin internet, Brave, Edge y firewall/VPN)", () => {
    const baseEnv = {
      isSecureContext: true,
      isOnline: true,
      isBrave: false,
      isEdge: false,
      activeLang: "es-ES",
      usedLocalProcessing: false,
    };

    const insecure = diagnoseSpeechError("network", { ...baseEnv, isSecureContext: false });
    expect(insecure.message).toContain("localhost o HTTPS");

    const offline = diagnoseSpeechError("network", { ...baseEnv, isOnline: false });
    expect(offline.message).toContain("Sin conexión");

    const brave = diagnoseSpeechError("network", { ...baseEnv, isBrave: true });
    expect(brave.message).toContain("Brave");
    expect(brave.hint).toContain("Win + H");

    const edge = diagnoseSpeechError("network", { ...baseEnv, isEdge: true });
    expect(edge.message).toContain("Edge");

    const generic = diagnoseSpeechError("network", baseEnv);
    expect(generic.hint).toContain("VPN");
    expect(generic.isNetworkError).toBe(true);
  });
});
