"use client";

import * as React from "react";

export interface AudioRecorderState {
  readonly supported: boolean;
  readonly recording: boolean;
  readonly durationMs: number;
  readonly error: string | null;
  readonly startRecording: () => Promise<boolean>;
  readonly stopRecording: () => Promise<Blob | null>;
  readonly cancelRecording: () => void;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "audio/webm";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

/**
 * Browser-agnostic microphone recorder via MediaDevices + MediaRecorder.
 * Works across Chrome, Brave, Edge, Firefox, and Safari on localhost/HTTPS
 * without relying on browser-specific Web Speech cloud endpoints.
 */
export function useAudioRecorder(): AudioRecorderState {
  const [supported, setSupported] = React.useState(false);
  const [recording, setRecording] = React.useState(false);
  const [durationMs, setDurationMs] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = React.useRef<number>(0);

  const releaseTracks = React.useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";
    setSupported(ok);

    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      releaseTracks();
    };
  }, [releaseTracks]);

  const startRecording = React.useCallback(async (): Promise<boolean> => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Tu navegador no soporta grabación de audio con micrófono.");
      return false;
    }
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setError("El micrófono requiere abrir Moni en http://localhost o HTTPS.");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mediaRecorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setDurationMs(0);
      setRecording(true);

      timerRef.current = setInterval(() => {
        setDurationMs(Date.now() - startedAtRef.current);
      }, 150);

      recorder.start(250);
      return true;
    } catch (err) {
      releaseTracks();
      setRecording(false);
      const name = err instanceof DOMException ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setError(
          "Permiso de micrófono denegado. Habilita el micrófono en la barra de direcciones."
        );
      } else if (name === "NotFoundError") {
        setError("No se encontró ningún micrófono conectado.");
      } else {
        setError("No se pudo iniciar la grabación de audio.");
      }
      return false;
    }
  }, [releaseTracks]);

  const stopRecording = React.useCallback(async (): Promise<Blob | null> => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      setRecording(false);
      releaseTracks();
      return null;
    }

    return new Promise<Blob | null>((resolve) => {
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];
        mediaRecorderRef.current = null;
        setRecording(false);
        releaseTracks();
        resolve(blob.size > 0 ? blob : null);
      };
      try {
        recorder.stop();
      } catch {
        setRecording(false);
        releaseTracks();
        resolve(null);
      }
    });
  }, [releaseTracks]);

  const cancelRecording = React.useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    setRecording(false);
    setDurationMs(0);
    releaseTracks();
  }, [releaseTracks]);

  return {
    supported,
    recording,
    durationMs,
    error,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
