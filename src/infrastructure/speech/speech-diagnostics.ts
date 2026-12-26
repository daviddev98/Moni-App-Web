export const SPEECH_LOCALE_CHAIN = ["es-HN", "es-MX", "es-419", "es-ES"] as const;

export type SpeechLocaleOption = "auto" | (typeof SPEECH_LOCALE_CHAIN)[number];

export interface SpeechEnvironmentInfo {
  readonly isSecureContext: boolean;
  readonly isOnline: boolean;
  readonly isBrave: boolean;
  readonly isEdge: boolean;
  readonly activeLang: string;
  readonly usedLocalProcessing: boolean;
}

export interface SpeechErrorDiagnosis {
  readonly message: string;
  readonly hint: string | null;
  readonly permissionDenied: boolean;
  readonly isNetworkError: boolean;
}

/**
 * Determines whether the speech hook should automatically retry with the next
 * Spanish locale in SPEECH_LOCALE_CHAIN.
 *
 * In Chrome and Microsoft Edge, regional subtags like "es-HN" or "es-419" often
 * trigger a generic "network" error instead of "language-not-supported" when the
 * cloud speech backend rejects the regional profile. Retrying up to "es-ES"
 * resolves regional-tag network errors transparently.
 */
export function shouldRetryWithNextLocale(
  errorCode: string,
  currentIndex: number,
  localeChain: readonly string[]
): boolean {
  if (currentIndex + 1 >= localeChain.length) return false;
  return errorCode === "language-not-supported" || errorCode === "network";
}

export function buildLocaleChain(selected: SpeechLocaleOption): readonly string[] {
  if (selected === "auto") {
    return SPEECH_LOCALE_CHAIN;
  }
  const rest = SPEECH_LOCALE_CHAIN.filter((loc) => loc !== selected);
  return [selected, ...rest];
}

export function diagnoseSpeechError(
  code: string,
  env: SpeechEnvironmentInfo
): SpeechErrorDiagnosis {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return {
        message: "Permiso de micrófono denegado por el navegador.",
        hint: "Haz clic en el ícono de candado/micrófono en la barra de direcciones para permitir el micrófono, o usa Modo texto.",
        permissionDenied: true,
        isNetworkError: false,
      };
    case "audio-capture":
      return {
        message: "No se detectó un micrófono disponible en este dispositivo.",
        hint: "Verifica que tu micrófono esté conectado y seleccionado en Windows, o usa Modo texto.",
        permissionDenied: false,
        isNetworkError: false,
      };
    case "no-speech":
      return {
        message: "No se detectó voz. Intenta hablar un poco más cerca del micrófono.",
        hint: null,
        permissionDenied: false,
        isNetworkError: false,
      };
    case "aborted":
      return {
        message: "",
        hint: null,
        permissionDenied: false,
        isNetworkError: false,
      };
    case "network": {
      if (!env.isSecureContext) {
        return {
          message: "El dictado por voz requiere contexto seguro (http://localhost o HTTPS).",
          hint: "Abre Moni desde http://localhost:3000 (no por IP local sin HTTPS) o usa Modo texto.",
          permissionDenied: false,
          isNetworkError: true,
        };
      }
      if (!env.isOnline) {
        return {
          message: "Sin conexión a internet para el servicio de voz del navegador.",
          hint: "Conéctate a internet, instala el paquete de voz local si tu navegador lo ofrece, o usa Modo texto (en Windows puedes dictar con Win + H).",
          permissionDenied: false,
          isNetworkError: true,
        };
      }
      if (env.isBrave) {
        return {
          message:
            "Brave bloquea por privacidad el servidor de voz en la nube de Google (error 'network').",
          hint: "Puedes abrir Moni en Google Chrome, activar el reconocimiento local si aparece disponible, o usar Modo texto con el dictado nativo de Windows (Win + H).",
          permissionDenied: false,
          isNetworkError: true,
        };
      }
      if (env.isEdge) {
        return {
          message:
            "Microsoft Edge no pudo conectar con su servicio de dictado en la nube (error 'network').",
          hint: "Se probaron todos los idiomas (es-HN → es-MX → es-419 → es-ES). Puedes usar Google Chrome, o pulsar Modo texto y dictar con Windows (Win + H).",
          permissionDenied: false,
          isNetworkError: true,
        };
      }
      return {
        message:
          "El navegador no pudo conectar con el servicio de voz (error 'network') tras probar es-HN, es-MX, es-419 y es-ES.",
        hint: "Suele ocurrir por VPN, firewall, DNS bloqueado o navegador Chromium sin claves de voz de Google. Puedes reintentar, abrir en Google Chrome o usar Modo texto con dictado de Windows (Win + H).",
        permissionDenied: false,
        isNetworkError: true,
      };
    }
    default:
      return {
        message: `No se pudo completar el reconocimiento de voz (${code}).`,
        hint: "Intenta nuevamente o continúa desde Modo texto / Demo.",
        permissionDenied: false,
        isNetworkError: false,
      };
  }
}
