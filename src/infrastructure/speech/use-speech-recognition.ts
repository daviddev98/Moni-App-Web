"use client";

import * as React from "react";
import {
  buildLocaleChain,
  diagnoseSpeechError,
  shouldRetryWithNextLocale,
  SPEECH_LOCALE_CHAIN,
  type SpeechLocaleOption,
} from "./speech-diagnostics";

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike extends Event {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onstart: ((ev: Event) => void) | null;
  onend: ((ev: Event) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionAvailabilityOptions {
  readonly langs: readonly string[];
  readonly processLocally?: boolean;
}

type LocalPackAvailability = "available" | "downloadable" | "downloading" | "unavailable";

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstanceLike;
  available?: (options: SpeechRecognitionAvailabilityOptions) => Promise<LocalPackAvailability>;
  install?: (options: SpeechRecognitionAvailabilityOptions) => Promise<boolean>;
}

interface NavigatorWithBrave extends Navigator {
  readonly brave?: { readonly isBrave?: () => Promise<boolean> };
}

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export type LocalSpeechStatus = "checking" | "available" | "downloadable" | "downloading" | "unsupported";

export interface SpeechRecognitionState {
  readonly supported: boolean;
  readonly listening: boolean;
  readonly retrying: boolean;
  readonly interimTranscript: string;
  readonly finalTranscript: string;
  readonly activeLang: string;
  readonly selectedLocale: SpeechLocaleOption;
  readonly setSelectedLocale: (locale: SpeechLocaleOption) => void;
  readonly usingLocalProcessing: boolean;
  readonly localStatus: LocalSpeechStatus;
  readonly error: string | null;
  readonly errorHint: string | null;
  readonly isNetworkError: boolean;
  readonly permissionDenied: boolean;
  readonly startListening: (overrideLocale?: SpeechLocaleOption) => void;
  readonly stopListening: () => void;
  readonly installLocalLanguagePack: () => Promise<boolean>;
  readonly reset: () => void;
}

function getSpeechCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function detachAndAbort(instance: SpeechRecognitionInstanceLike | null) {
  if (!instance) return;
  instance.onstart = null;
  instance.onresult = null;
  instance.onerror = null;
  instance.onend = null;
  try {
    instance.abort();
  } catch {
    // ignore cleanup error
  }
}

export function useSpeechRecognition(options?: {
  readonly onFinalTranscript?: (transcript: string) => void;
}): SpeechRecognitionState {
  const [supported, setSupported] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const [interimTranscript, setInterimTranscript] = React.useState("");
  const [finalTranscript, setFinalTranscript] = React.useState("");
  const [selectedLocale, setSelectedLocale] = React.useState<SpeechLocaleOption>("auto");
  const [activeLang, setActiveLang] = React.useState<string>(SPEECH_LOCALE_CHAIN[0]);
  const [usingLocalProcessing, setUsingLocalProcessing] = React.useState(false);
  const [localStatus, setLocalStatus] = React.useState<LocalSpeechStatus>("unsupported");
  const [error, setError] = React.useState<string | null>(null);
  const [errorHint, setErrorHint] = React.useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = React.useState(false);
  const [permissionDenied, setPermissionDenied] = React.useState(false);

  const recognitionRef = React.useRef<SpeechRecognitionInstanceLike | null>(null);
  const retryTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasFinalRef = React.useRef(false);
  const isBraveRef = React.useRef(false);
  const localLangRef = React.useRef<string | null>(null);
  const onFinalRef = React.useRef(options?.onFinalTranscript);
  onFinalRef.current = options?.onFinalTranscript;

  // Detect browser support, Brave browser, and on-device Web Speech API capability upfront
  React.useEffect(() => {
    const Ctor = getSpeechCtor();
    setSupported(Boolean(Ctor));

    let cancelled = false;

    async function probeEnvironment() {
      if (typeof navigator !== "undefined") {
        const nav = navigator as NavigatorWithBrave;
        if (nav.brave?.isBrave) {
          try {
            const braveDetected = await nav.brave.isBrave();
            if (!cancelled) isBraveRef.current = braveDetected;
          } catch {
            if (!cancelled) isBraveRef.current = true;
          }
        }
      }

      if (!Ctor || typeof Ctor.available !== "function") {
        if (!cancelled) setLocalStatus("unsupported");
        return;
      }

      if (!cancelled) setLocalStatus("checking");
      for (const candidateLang of ["es-HN", "es-MX", "es-ES"]) {
        try {
          const status = await Ctor.available({ langs: [candidateLang], processLocally: true });
          if (cancelled) return;
          if (status === "available") {
            localLangRef.current = candidateLang;
            setLocalStatus("available");
            return;
          }
          if (status === "downloadable" || status === "downloading") {
            localLangRef.current = candidateLang;
            setLocalStatus(status);
            return;
          }
        } catch {
          // ignore probe error
        }
      }
      if (!cancelled) setLocalStatus("unsupported");
    }

    void probeEnvironment();

    return () => {
      cancelled = true;
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      detachAndAbort(recognitionRef.current);
      recognitionRef.current = null;
    };
  }, []);

  const installLocalLanguagePack = React.useCallback(async (): Promise<boolean> => {
    const Ctor = getSpeechCtor();
    const targetLang = localLangRef.current ?? "es-ES";
    if (!Ctor || typeof Ctor.install !== "function") return false;
    setLocalStatus("downloading");
    try {
      const ok = await Ctor.install({ langs: [targetLang], processLocally: true });
      if (ok) {
        localLangRef.current = targetLang;
        setLocalStatus("available");
        setError(null);
        setErrorHint(null);
        setIsNetworkError(false);
        return true;
      }
      setLocalStatus("downloadable");
      return false;
    } catch {
      setLocalStatus("downloadable");
      return false;
    }
  }, []);

  const launchAttempt = React.useCallback(
    (chain: readonly string[], idx: number, tryLocal: boolean) => {
      const Ctor = getSpeechCtor();
      if (!Ctor) {
        setSupported(false);
        setError("Este navegador no soporta Web Speech API. Usa el modo texto / simulador.");
        return;
      }

      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      detachAndAbort(recognitionRef.current);

      const lang = chain[idx] ?? "es-ES";
      setActiveLang(lang);
      setUsingLocalProcessing(tryLocal);
      setError(null);
      setErrorHint(null);
      setIsNetworkError(false);
      setPermissionDenied(false);
      setInterimTranscript("");

      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      if (tryLocal && "processLocally" in recognition) {
        recognition.processLocally = true;
      }

      let latestInterim = "";
      let handledError = false;

      recognition.onstart = () => {
        setRetrying(false);
        setListening(true);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = "";
        let finalChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript ?? "";
          if (res?.isFinal) {
            finalChunk += text;
          } else {
            interim += text;
          }
        }
        if (interim) {
          latestInterim = interim.trim();
          setInterimTranscript(latestInterim);
        }
        if (finalChunk) {
          const cleaned = finalChunk.trim();
          hasFinalRef.current = true;
          latestInterim = cleaned;
          setFinalTranscript(cleaned);
          setInterimTranscript("");
          onFinalRef.current?.(cleaned);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        handledError = true;
        detachAndAbort(recognition);
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }

        // If on-device attempt failed, fall back to cloud locale chain
        if (tryLocal) {
          setRetrying(true);
          retryTimerRef.current = setTimeout(() => {
            launchAttempt(chain, 0, false);
          }, 120);
          return;
        }

        // Retry next Spanish locale on both language-not-supported and network errors
        if (shouldRetryWithNextLocale(event.error, idx, chain)) {
          setRetrying(true);
          retryTimerRef.current = setTimeout(() => {
            launchAttempt(chain, idx + 1, false);
          }, 150);
          return;
        }

        setRetrying(false);
        setListening(false);

        const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
        const diagnosis = diagnoseSpeechError(event.error, {
          isSecureContext: typeof window !== "undefined" ? window.isSecureContext : true,
          isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
          isBrave: isBraveRef.current,
          isEdge: ua.includes("Edg/"),
          activeLang: lang,
          usedLocalProcessing: tryLocal,
        });

        if (diagnosis.message) setError(diagnosis.message);
        setErrorHint(diagnosis.hint);
        setIsNetworkError(diagnosis.isNetworkError);
        setPermissionDenied(diagnosis.permissionDenied);
      };

      recognition.onend = () => {
        if (handledError) return;
        setListening(false);
        setRetrying(false);
        if (latestInterim && !hasFinalRef.current) {
          hasFinalRef.current = true;
          setFinalTranscript(latestInterim);
          setInterimTranscript("");
          onFinalRef.current?.(latestInterim);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setListening(false);
        setRetrying(false);
        setError("No se pudo iniciar el micrófono. Verifica permisos o usa el modo texto.");
      }
    },
    []
  );

  const startListening = React.useCallback(
    (overrideLocale?: SpeechLocaleOption) => {
      hasFinalRef.current = false;
      setFinalTranscript("");
      setInterimTranscript("");
      setRetrying(false);

      const effectiveLocale = overrideLocale ?? selectedLocale;
      const chain = buildLocaleChain(effectiveLocale);

      // Prefer on-device recognition automatically when already installed & ready
      if (localStatus === "available" && localLangRef.current) {
        const localChain = [
          localLangRef.current,
          ...chain.filter((l) => l !== localLangRef.current),
        ];
        launchAttempt(localChain, 0, true);
        return;
      }

      launchAttempt(chain, 0, false);
    },
    [selectedLocale, localStatus, launchAttempt]
  );

  const stopListening = React.useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setRetrying(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  }, []);

  const reset = React.useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    detachAndAbort(recognitionRef.current);
    recognitionRef.current = null;
    hasFinalRef.current = false;
    setListening(false);
    setRetrying(false);
    setInterimTranscript("");
    setFinalTranscript("");
    setError(null);
    setErrorHint(null);
    setIsNetworkError(false);
    setPermissionDenied(false);
  }, []);

  return {
    supported,
    listening,
    retrying,
    interimTranscript,
    finalTranscript,
    activeLang,
    selectedLocale,
    setSelectedLocale,
    usingLocalProcessing,
    localStatus,
    error,
    errorHint,
    isNetworkError,
    permissionDenied,
    startListening,
    stopListening,
    installLocalLanguagePack,
    reset,
  };
}
