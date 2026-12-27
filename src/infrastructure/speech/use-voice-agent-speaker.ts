"use client";

import * as React from "react";

const AUTO_SPEAK_KEY = "moni_voice_agent_autospeak_v1";

export interface VoiceAgentSpeakerState {
  readonly speaking: boolean;
  readonly loading: boolean;
  readonly autoSpeak: boolean;
  readonly setAutoSpeak: (enabled: boolean) => void;
  readonly lastEngine: "GEMINI_TTS" | "BROWSER_TTS" | null;
  readonly speak: (text: string, options?: { readonly preferGemini?: boolean }) => Promise<void>;
  readonly stop: () => void;
}

function pickBestSpanishBrowserVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;

  const preferredLangs = ["es-HN", "es-MX", "es-419", "es-US", "es-ES", "es"];
  for (const lang of preferredLangs) {
    // Prefer natural / neural / Google / Microsoft voices when available
    const natural = voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith(lang.toLowerCase()) &&
        /natural|neural|google|dalia|sabina|elena|helena|paulina/i.test(v.name)
    );
    if (natural) return natural;
    const anyMatch = voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase()));
    if (anyMatch) return anyMatch;
  }
  return null;
}

/**
 * Plays Moni's voice agent replies naturally:
 * 1) Attempts Gemini Neural TTS (/api/voice/speak -> audio/wav) when Gemini is configured.
 * 2) Falls back seamlessly to the browser's best Spanish SpeechSynthesis voice.
 */
export function useVoiceAgentSpeaker(): VoiceAgentSpeakerState {
  const [speaking, setSpeaking] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [autoSpeak, setAutoSpeakState] = React.useState(true);
  const [lastEngine, setLastEngine] = React.useState<"GEMINI_TTS" | "BROWSER_TTS" | null>(null);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const sessionIdRef = React.useRef(0);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(AUTO_SPEAK_KEY);
      if (saved === "false") setAutoSpeakState(false);
    } catch {
      // ignore
    }
  }, []);

  const setAutoSpeak = React.useCallback((enabled: boolean) => {
    setAutoSpeakState(enabled);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(AUTO_SPEAK_KEY, enabled ? "true" : "false");
      } catch {
        // ignore
      }
    }
  }, []);

  const stop = React.useCallback(() => {
    sessionIdRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      const el = audioRef.current;
      el.onplay = null;
      el.onended = null;
      el.onerror = null;
      el.pause();
      el.removeAttribute("src");
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setLoading(false);
    setSpeaking(false);
  }, []);

  React.useEffect(() => stop, [stop]);

  const speakWithBrowserTts = React.useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeaking(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "es-HN";
      utterance.rate = 1.02;
      utterance.pitch = 1.0;
      const voice = pickBestSpanishBrowserVoice();
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.onstart = () => {
        setLastEngine("BROWSER_TTS");
        setSpeaking(true);
      };
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeaking(false);
    }
  }, []);

  const speak = React.useCallback(
    async (text: string, options?: { readonly preferGemini?: boolean }) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      stop();
      const mySession = sessionIdRef.current;

      if (options?.preferGemini !== false) {
        setLoading(true);
        const controller = new AbortController();
        abortRef.current = controller;
        try {
          const res = await fetch("/api/voice/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: cleaned }),
            signal: controller.signal,
          });

          if (controller.signal.aborted || sessionIdRef.current !== mySession) return;

          if (res.ok && res.headers.get("content-type")?.startsWith("audio/")) {
            const blob = await res.blob();
            if (controller.signal.aborted || sessionIdRef.current !== mySession) return;
            const url = URL.createObjectURL(blob);
            objectUrlRef.current = url;
            const audio = new Audio(url);
            audioRef.current = audio;

            audio.onplay = () => {
              if (sessionIdRef.current !== mySession) return;
              setLoading(false);
              setLastEngine("GEMINI_TTS");
              setSpeaking(true);
            };
            audio.onended = () => {
              if (sessionIdRef.current !== mySession) return;
              setSpeaking(false);
              if (objectUrlRef.current === url) {
                URL.revokeObjectURL(url);
                objectUrlRef.current = null;
              }
            };
            audio.onerror = () => {
              if (sessionIdRef.current !== mySession) return;
              setLoading(false);
              setSpeaking(false);
              speakWithBrowserTts(cleaned);
            };

            await audio.play();
            return;
          }
        } catch (err) {
          if (
            (err instanceof DOMException && err.name === "AbortError") ||
            sessionIdRef.current !== mySession
          ) {
            setLoading(false);
            return;
          }
        } finally {
          if (sessionIdRef.current === mySession) {
            setLoading(false);
          }
        }
      }

      if (sessionIdRef.current !== mySession) return;
      speakWithBrowserTts(cleaned);
    },
    [stop, speakWithBrowserTts]
  );

  return {
    speaking,
    loading,
    autoSpeak,
    setAutoSpeak,
    lastEngine,
    speak,
    stop,
  };
}
