"use client";

import * as React from "react";
import {
  AlertCircle,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  Keyboard,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { confirmVoiceDraftAction } from "@/app/actions/moni-actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { Account } from "@/domain/finance/account";
import type { Category } from "@/domain/finance/category";
import type { CreditCard } from "@/domain/finance/credit-card";
import { decimalStringToCents, type Currency } from "@/domain/shared/money";
import type { VoiceOperationType } from "@/domain/voice/operation-detector";
import type { VoiceAgentFollowUpIntent } from "@/domain/voice/voice-agent-message";
import type { ParsedVoiceCommand } from "@/domain/voice/voice-command";
import type { SpeechLocaleOption } from "@/infrastructure/speech/speech-diagnostics";
import { useAudioRecorder } from "@/infrastructure/speech/use-audio-recorder";
import { useSpeechRecognition } from "@/infrastructure/speech/use-speech-recognition";
import { useVoiceAgentSpeaker } from "@/infrastructure/speech/use-voice-agent-speaker";
import { fmtMoney, toDecimalString } from "@/lib/utils";

export const DEMO_VOICE_PHRASES: readonly string[] = [
  "Acabo de gastar 500 lempiras en gasolina en la tarjeta de Ficohsa",
  "Gasté 500 lempiras en gasolina con la tarjeta BAC1",
  "Pagué 25 dólares en Spotify con BAC2",
  "Recibí 10,500 lempiras de salario en Banpaís",
  "Transferí 3,000 lempiras de Banpaís a la tarjeta BAC1",
  "Gasté 150 en café en efectivo ayer",
  "Me pagan cuarenta y ocho mil el 6 de enero",
] as const;

interface VoiceEntryModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly accounts: readonly Account[];
  readonly cards: readonly CreditCard[];
  readonly categories: readonly Category[];
  readonly today: string;
}

interface VoiceStatusPayload {
  readonly geminiConfigured: boolean;
  readonly model: string;
  readonly ttsModel: string;
  readonly ttsVoice: string;
}

interface DictateApiResponse {
  readonly ok: boolean;
  readonly draft?: ParsedVoiceCommand;
  readonly agentMessage?: string;
  readonly engine?: "GEMINI" | "DETERMINISTIC";
  readonly fallbackNotice?: string | null;
  readonly error?: string;
}

interface FollowUpApiResponse {
  readonly ok: boolean;
  readonly intent?: VoiceAgentFollowUpIntent;
  readonly userReplyTranscript?: string;
  readonly updatedDraft?: ParsedVoiceCommand;
  readonly agentMessage?: string;
  readonly engine?: "GEMINI" | "DETERMINISTIC";
  readonly error?: string;
}

function confidenceBadgeVariant(level: ParsedVoiceCommand["confidenceLevel"]) {
  if (level === "ALTA") return "positive" as const;
  if (level === "MEDIA") return "warning" as const;
  return "destructive" as const;
}

function encodeEntityValue(kind: "ACCOUNT" | "CARD", id: string): string {
  return `${kind}:${id}`;
}

function decodeEntityValue(val: string): { kind: "ACCOUNT" | "CARD"; id: string } | null {
  if (!val || val === "NONE") return null;
  const [kind, ...rest] = val.split(":");
  const id = rest.join(":");
  if ((kind === "ACCOUNT" || kind === "CARD") && id) {
    return { kind, id };
  }
  return null;
}

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function VoiceEntryModal({
  open,
  onOpenChange,
  accounts,
  cards,
  categories,
  today,
}: VoiceEntryModalProps) {
  const [voiceStatus, setVoiceStatus] = React.useState<VoiceStatusPayload | null>(null);
  const [inputMode, setInputMode] = React.useState<"mic" | "text">("mic");
  const [textInput, setTextInput] = React.useState("");
  const [parsing, setParsing] = React.useState(false);
  const [captureError, setCaptureError] = React.useState<string | null>(null);

  const [draft, setDraft] = React.useState<ParsedVoiceCommand | null>(null);
  const [agentMessage, setAgentMessage] = React.useState<string>("");
  const [lastUserReply, setLastUserReply] = React.useState<string | null>(null);
  const [activeEngine, setActiveEngine] = React.useState<"GEMINI" | "DETERMINISTIC">("DETERMINISTIC");
  const [fallbackNotice, setFallbackNotice] = React.useState<string | null>(null);

  // Follow-up agent controls
  const [replyTextInput, setReplyTextInput] = React.useState("");
  const [replyBusy, setReplyBusy] = React.useState(false);
  const [followUpRecording, setFollowUpRecording] = React.useState(false);

  const textAreaRef = React.useRef<HTMLTextAreaElement | null>(null);

  // Editable confirmation fields
  const [operationType, setOperationType] = React.useState<VoiceOperationType>("GASTO");
  const [amountStr, setAmountStr] = React.useState("");
  const [currency, setCurrency] = React.useState<Currency>("HNL");
  const [sourceVal, setSourceVal] = React.useState("NONE");
  const [destVal, setDestVal] = React.useState("NONE");
  const [categoryId, setCategoryId] = React.useState("NONE");
  const [date, setDate] = React.useState(today);
  const [description, setDescription] = React.useState("");
  const [saveAsPlanned, setSaveAsPlanned] = React.useState(false);
  const [confirmErrors, setConfirmErrors] = React.useState<string[]>([]);
  const [saving, setSaving] = React.useState(false);

  const recorder = useAudioRecorder();
  const speaker = useVoiceAgentSpeaker();

  const geminiEnabled = voiceStatus?.geminiConfigured === true;

  // Load Gemini status whenever modal opens
  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/voice/status", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<VoiceStatusPayload>) : null))
      .then((data) => {
        if (!cancelled && data) setVoiceStatus(data);
      })
      .catch(() => {
        // ignore status error
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const applyDraftToForm = React.useCallback((d: ParsedVoiceCommand) => {
    setDraft(d);
    setOperationType(d.operationType ?? "GASTO");
    setAmountStr(d.amountCents !== null ? toDecimalString(d.amountCents) : "");
    setCurrency(d.currency);

    if (d.sourceCardId) setSourceVal(encodeEntityValue("CARD", d.sourceCardId));
    else if (d.sourceAccountId) setSourceVal(encodeEntityValue("ACCOUNT", d.sourceAccountId));
    else setSourceVal("NONE");

    if (d.destinationCardId) setDestVal(encodeEntityValue("CARD", d.destinationCardId));
    else if (d.destinationAccountId)
      setDestVal(encodeEntityValue("ACCOUNT", d.destinationAccountId));
    else setDestVal("NONE");

    setCategoryId(d.categoryId ?? d.suggestedCategoryId ?? "NONE");
    setDate(d.date);
    setDescription(d.description);
    setSaveAsPlanned(d.isPlannedSuggestion);
  }, []);

  const buildCurrentDraftSnapshot = React.useCallback((): ParsedVoiceCommand | null => {
    if (!draft) return null;
    const centsRes = decimalStringToCents(amountStr);
    const src = decodeEntityValue(sourceVal);
    const dst = decodeEntityValue(destVal);
    return {
      ...draft,
      operationType,
      amountCents: centsRes.ok && centsRes.value > 0 ? centsRes.value : null,
      currency,
      sourceAccountId: src?.kind === "ACCOUNT" ? src.id : null,
      sourceCardId: src?.kind === "CARD" ? src.id : null,
      destinationAccountId: dst?.kind === "ACCOUNT" ? dst.id : null,
      destinationCardId: dst?.kind === "CARD" ? dst.id : null,
      categoryId: categoryId !== "NONE" ? categoryId : null,
      date,
      description,
      isPlannedSuggestion: saveAsPlanned,
    };
  }, [
    draft,
    amountStr,
    sourceVal,
    destVal,
    operationType,
    currency,
    categoryId,
    date,
    description,
    saveAsPlanned,
  ]);

  const runDictation = React.useCallback(
    async (payload: { readonly audio?: Blob; readonly transcript?: string }) => {
      setParsing(true);
      setCaptureError(null);
      setConfirmErrors([]);
      setLastUserReply(null);
      speaker.stop();

      try {
        const fd = new FormData();
        if (payload.audio) {
          const ext = payload.audio.type.includes("mp4") ? "m4a" : "webm";
          fd.append("audio", new File([payload.audio], `dictado.${ext}`, { type: payload.audio.type }));
        }
        if (payload.transcript) {
          fd.append("transcript", payload.transcript);
        }

        const res = await fetch("/api/voice/dictate", { method: "POST", body: fd });
        const data = (await res.json()) as DictateApiResponse;

        if (!res.ok || !data.ok || !data.draft) {
          setCaptureError(data.error ?? "No se pudo interpretar el dictado.");
          return;
        }

        applyDraftToForm(data.draft);
        setActiveEngine(data.engine ?? "DETERMINISTIC");
        setFallbackNotice(data.fallbackNotice ?? null);

        const spokenMsg = data.agentMessage ?? "";
        setAgentMessage(spokenMsg);
        if (spokenMsg && speaker.autoSpeak) {
          void speaker.speak(spokenMsg, { preferGemini: geminiEnabled });
        }
      } catch {
        setCaptureError("Error al comunicarse con el servidor de dictado.");
      } finally {
        setParsing(false);
      }
    },
    [applyDraftToForm, speaker, geminiEnabled]
  );

  // Browser Web Speech fallback (only used when Gemini is NOT configured)
  const speech = useSpeechRecognition({
    onFinalTranscript: (transcript) => {
      setTextInput(transcript);
      void runDictation({ transcript });
    },
  });

  // Cleanup when modal closes
  React.useEffect(() => {
    if (!open) {
      speech.reset();
      recorder.cancelRecording();
      speaker.stop();
      setFollowUpRecording(false);
    } else if (!geminiEnabled && !speech.supported && !recorder.supported) {
      setInputMode("text");
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredCategories = React.useMemo(() => {
    const kind = operationType === "INGRESO" ? "INGRESO" : "GASTO";
    return categories.filter((c) => c.kind === kind);
  }, [categories, operationType]);

  function resetToCapture() {
    speaker.stop();
    recorder.cancelRecording();
    speech.reset();
    setDraft(null);
    setAgentMessage("");
    setLastUserReply(null);
    setReplyTextInput("");
    setConfirmErrors([]);
    setCaptureError(null);
    setFallbackNotice(null);
    setFollowUpRecording(false);
  }

  function switchToTextAndFocus() {
    setInputMode("text");
    setTimeout(() => textAreaRef.current?.focus(), 60);
  }

  async function handleGeminiRecordToggle() {
    if (recorder.recording) {
      const blob = await recorder.stopRecording();
      if (blob) {
        await runDictation({ audio: blob });
      }
    } else {
      setCaptureError(null);
      speaker.stop();
      await recorder.startRecording();
    }
  }

  async function saveDraftNow(targetDraft?: ParsedVoiceCommand) {
    const current = targetDraft ?? buildCurrentDraftSnapshot();
    if (!current) return false;
    setConfirmErrors([]);

    if (!current.operationType || current.amountCents === null || current.amountCents <= 0) {
      setConfirmErrors(["Completa el tipo y un monto válido mayor que cero antes de guardar."]);
      return false;
    }

    setSaving(true);
    try {
      const res = await confirmVoiceDraftAction({
        saveAsPlanned: current.isPlannedSuggestion,
        operationType: current.operationType,
        amountCents: current.amountCents,
        currency: current.currency,
        sourceAccountId: current.sourceAccountId,
        sourceCardId: current.sourceCardId,
        destinationAccountId: current.destinationAccountId,
        destinationCardId: current.destinationCardId,
        categoryId:
          current.operationType === "GASTO" || current.operationType === "INGRESO"
            ? current.categoryId
            : null,
        date: current.date,
        description: current.description.trim() || "Movimiento por voz",
        originalTranscript: current.originalTranscript,
        parserUsed: current.parserSource,
        confidence: current.overallConfidence,
      });

      if (!res.ok) {
        const msgs = res.errors.map((er) => er.message);
        setConfirmErrors(msgs);
        const failSpeech = `No pude guardar todavía: ${msgs[0] ?? "faltan datos"}.`;
        setAgentMessage(failSpeech);
        if (speaker.autoSpeak) {
          void speaker.speak(failSpeech, { preferGemini: geminiEnabled });
        }
        return false;
      }

      const savedMsg = current.isPlannedSuggestion
        ? `Listo, guardé tu movimiento proyectado de ${fmtMoney(current.amountCents, current.currency)}.`
        : `Listo, guardé tu movimiento de ${fmtMoney(current.amountCents, current.currency)}.`;

      toast.success(
        current.isPlannedSuggestion
          ? "Proyectado guardado desde voz"
          : "Movimiento registrado por voz",
        {
          description: `${fmtMoney(current.amountCents, current.currency)} · ${current.description}`,
        }
      );

      if (speaker.autoSpeak) {
        void speaker.speak(savedMsg, { preferGemini: geminiEnabled });
      }
      resetToCapture();
      setTextInput("");
      onOpenChange(false);
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveDraftNow();
  }

  async function submitAgentFollowUp(payload: { readonly audio?: Blob; readonly replyText?: string }) {
    const snapshot = buildCurrentDraftSnapshot();
    if (!snapshot) return;

    setReplyBusy(true);
    setConfirmErrors([]);
    speaker.stop();

    try {
      const fd = new FormData();
      fd.append("currentDraftJson", JSON.stringify(snapshot));
      if (payload.audio) {
        const ext = payload.audio.type.includes("mp4") ? "m4a" : "webm";
        fd.append("audio", new File([payload.audio], `respuesta.${ext}`, { type: payload.audio.type }));
      }
      if (payload.replyText) {
        fd.append("replyText", payload.replyText);
      }

      const res = await fetch("/api/voice/followup", { method: "POST", body: fd });
      const data = (await res.json()) as FollowUpApiResponse;

      if (!res.ok || !data.ok || !data.updatedDraft) {
        toast.error(data.error ?? "No se pudo procesar tu respuesta.");
        return;
      }

      if (data.userReplyTranscript) {
        setLastUserReply(data.userReplyTranscript);
      }
      setReplyTextInput("");
      applyDraftToForm(data.updatedDraft);

      const nextMsg = data.agentMessage ?? "";
      setAgentMessage(nextMsg);

      if (data.intent === "CANCEL") {
        if (nextMsg && speaker.autoSpeak) {
          void speaker.speak(nextMsg, { preferGemini: geminiEnabled });
        }
        toast.info("Borrador descartado");
        resetToCapture();
        onOpenChange(false);
        return;
      }

      if (data.intent === "CONFIRM") {
        await saveDraftNow(data.updatedDraft);
        return;
      }

      if (nextMsg && speaker.autoSpeak) {
        void speaker.speak(nextMsg, { preferGemini: geminiEnabled });
      }
    } catch {
      toast.error("Error al comunicar con el agente de voz.");
    } finally {
      setReplyBusy(false);
    }
  }

  async function handleFollowUpMicToggle() {
    if (followUpRecording) {
      setFollowUpRecording(false);
      const blob = await recorder.stopRecording();
      if (blob) {
        await submitAgentFollowUp({ audio: blob });
      }
    } else {
      speaker.stop();
      const started = await recorder.startRecording();
      if (started) setFollowUpRecording(true);
    }
  }

  async function handleInstallLocalPack() {
    const ok = await speech.installLocalLanguagePack();
    if (ok) {
      toast.success("Paquete de voz local listo.");
    } else {
      toast.error("No se pudo instalar el paquete de voz local en este navegador.");
    }
  }

  const needsSource =
    operationType === "GASTO" ||
    operationType === "PAGO_TARJETA" ||
    operationType === "TRANSFERENCIA";
  const needsDestination =
    operationType === "INGRESO" ||
    operationType === "PAGO_TARJETA" ||
    operationType === "TRANSFERENCIA";
  const needsCategory = operationType === "GASTO" || operationType === "INGRESO";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              Registro inteligente por voz
            </DialogTitle>
            {voiceStatus && (
              <Badge variant={geminiEnabled ? "info" : "secondary"} className="text-[11px] gap-1">
                <Bot className="h-3 w-3" />
                {geminiEnabled ? `Gemini (${voiceStatus.model})` : "Modo local (sin API key)"}
              </Badge>
            )}
          </div>
          <DialogDescription>
            Dicta tu movimiento en español natural. El agente de voz Moni resumirá lo entendido y te
            preguntará si deseas modificar algo antes de guardar.
          </DialogDescription>
        </DialogHeader>

        {!draft ? (
          <div className="space-y-4">
            <Tabs value={inputMode} onValueChange={(v) => setInputMode(v as "mic" | "text")}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="mic" className="gap-2 min-h-10">
                  <Mic className="h-4 w-4" />
                  Micrófono
                </TabsTrigger>
                <TabsTrigger value="text" className="gap-2 min-h-10">
                  <Keyboard className="h-4 w-4" />
                  Modo texto / Demo
                </TabsTrigger>
              </TabsList>

              <TabsContent value="mic" className="space-y-4 pt-2">
                {geminiEnabled ? (
                  /* GEMINI AUDIO RECORDER MODE — works in Brave, Chrome, Edge, Firefox, Safari! */
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-muted/30 p-6 text-center space-y-4">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="info" className="text-[11px]">
                        Dictado multimodal con Gemini
                      </Badge>
                      <span>Funciona en cualquier navegador</span>
                    </div>

                    <button
                      type="button"
                      disabled={parsing || !recorder.supported}
                      onClick={() => void handleGeminiRecordToggle()}
                      aria-label={
                        recorder.recording
                          ? "Detener grabación y enviar a Gemini"
                          : "Grabar movimiento por voz con Gemini"
                      }
                      className={`relative flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:opacity-60 ${
                        recorder.recording
                          ? "bg-destructive text-destructive-foreground animate-pulse"
                          : "bg-primary text-primary-foreground hover:scale-105"
                      }`}
                    >
                      {parsing ? (
                        <Loader2 className="h-8 w-8 animate-spin" />
                      ) : recorder.recording ? (
                        <Square className="h-7 w-7 fill-current" />
                      ) : (
                        <Mic className="h-8 w-8" />
                      )}
                    </button>

                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {parsing
                          ? "Gemini está escuchando y analizando tu movimiento..."
                          : recorder.recording
                            ? `Grabando audio (${formatDuration(recorder.durationMs)})... Toca para enviar`
                            : "Toca el micrófono para dictar tu movimiento"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Ej: &ldquo;Acabo de gastar 500 lempiras en gasolina en la tarjeta de
                        Ficohsa&rdquo;
                      </p>
                    </div>
                  </div>
                ) : !speech.supported ? (
                  <Alert variant="warning">
                    <MicOff className="h-4 w-4" />
                    <AlertTitle>Micrófono no disponible en este navegador</AlertTitle>
                    <AlertDescription>
                      Agrega <code className="font-mono text-xs">GEMINI_API_KEY</code> en{" "}
                      <code className="font-mono text-xs">.env</code> para habilitar dictado con
                      Gemini en cualquier navegador, o usa la pestaña{" "}
                      <strong>Modo texto / Demo</strong>.
                    </AlertDescription>
                  </Alert>
                ) : (
                  /* FALLBACK: Browser Web Speech API when GEMINI_API_KEY is not set yet */
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-muted/30 p-6 text-center space-y-4">
                    <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        {speech.localStatus === "available" && (
                          <Badge variant="info" className="gap-1 text-[11px]">
                            <Cpu className="h-3 w-3" />
                            Reconocimiento local activo
                          </Badge>
                        )}
                        {speech.localStatus === "downloadable" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px] gap-1"
                            onClick={() => void handleInstallLocalPack()}
                          >
                            <Download className="h-3 w-3" />
                            Instalar voz sin conexión
                          </Button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto">
                        <span className="text-muted-foreground">Idioma:</span>
                        <Select
                          value={speech.selectedLocale}
                          onValueChange={(v) => speech.setSelectedLocale(v as SpeechLocaleOption)}
                          disabled={speech.listening || speech.retrying}
                        >
                          <SelectTrigger className="h-7 w-36 text-xs" aria-label="Idioma de dictado">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="auto">Auto (es-HN → es-ES)</SelectItem>
                            <SelectItem value="es-HN">Español Honduras</SelectItem>
                            <SelectItem value="es-MX">Español México</SelectItem>
                            <SelectItem value="es-419">Español Latam</SelectItem>
                            <SelectItem value="es-ES">Español (es-ES)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={
                        speech.listening || speech.retrying
                          ? speech.stopListening
                          : () => speech.startListening()
                      }
                      aria-label={speech.listening ? "Detener dictado" : "Comenzar a dictar"}
                      className={`relative flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring ${
                        speech.listening
                          ? "bg-destructive text-destructive-foreground animate-pulse"
                          : "bg-primary text-primary-foreground hover:scale-105"
                      }`}
                    >
                      {parsing ? (
                        <Loader2 className="h-8 w-8 animate-spin" />
                      ) : speech.listening ? (
                        <Square className="h-7 w-7 fill-current" />
                      ) : (
                        <Mic className="h-8 w-8" />
                      )}
                    </button>

                    <div className="space-y-1">
                      <p className="text-sm font-medium">
                        {speech.retrying
                          ? `Probando idioma alternativo (${speech.activeLang})...`
                          : speech.listening
                            ? `Escuchando (${speech.activeLang})... Habla ahora`
                            : "Toca el micrófono para dictar un movimiento"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Configura <code className="font-mono">GEMINI_API_KEY</code> en{" "}
                        <code className="font-mono">.env</code> para usar Gemini como servicio de
                        dictado y voz neural.
                      </p>
                    </div>

                    {(speech.interimTranscript || speech.finalTranscript) && (
                      <div className="w-full rounded-xl border border-border bg-card p-3 text-sm text-left">
                        <span className="text-xs font-medium text-muted-foreground block mb-1">
                          Texto detectado:
                        </span>
                        <p className="font-medium">
                          {speech.interimTranscript || speech.finalTranscript}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {(recorder.error || captureError) && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs">
                      {recorder.error || captureError}
                    </AlertDescription>
                  </Alert>
                )}

                {!geminiEnabled && speech.error && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle className="text-xs">{speech.error}</AlertTitle>
                    <AlertDescription className="space-y-2.5 pt-1 text-xs">
                      {speech.errorHint && <p>{speech.errorHint}</p>}
                      <div className="flex flex-wrap gap-2">
                        {speech.isNetworkError && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs bg-background/80 text-foreground"
                            onClick={() => speech.startListening("es-ES")}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reintentar con es-ES
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="h-8 text-xs"
                          onClick={switchToTextAndFocus}
                        >
                          <Keyboard className="h-3.5 w-3.5" />
                          Usar Modo texto / Win+H
                        </Button>
                      </div>
                    </AlertDescription>
                  </Alert>
                )}
              </TabsContent>

              <TabsContent value="text" className="space-y-4 pt-2">
                <div className="space-y-2">
                  <Label htmlFor="voice-sim-input">Escribe o dicta una frase</Label>
                  <Textarea
                    ref={textAreaRef}
                    id="voice-sim-input"
                    rows={3}
                    placeholder='Ej. "Acabo de gastar 500 lempiras en gasolina en la tarjeta de Ficohsa"'
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">
                      {geminiEnabled
                        ? "Se analizará con Gemini 2.5 Flash y el agente de voz."
                        : "Tip: en Windows presiona Win + H dentro del cuadro para dictar."}
                    </p>
                    <Button
                      type="button"
                      className="min-h-11 sm:min-h-10"
                      disabled={parsing || !textInput.trim()}
                      onClick={() => void runDictation({ transcript: textInput })}
                    >
                      {parsing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                      {parsing ? "Interpretando..." : "Interpretar frase"}
                    </Button>
                  </div>
                </div>

                {captureError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription className="text-xs">{captureError}</AlertDescription>
                  </Alert>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Frases de ejemplo rápidas (toca para probar):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {DEMO_VOICE_PHRASES.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        disabled={parsing}
                        onClick={() => {
                          setTextInput(phrase);
                          void runDictation({ transcript: phrase });
                        }}
                        className="rounded-lg border border-border bg-secondary/50 px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        &ldquo;{phrase}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        ) : (
          <form onSubmit={handleConfirmSubmit} className="space-y-4">
            {/* NATURAL VOICE AGENT CARD */}
            <div className="rounded-2xl border border-primary/40 bg-accent/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground ${
                      speaker.speaking ? "animate-pulse" : ""
                    }`}
                  >
                    <Bot className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      Agente de voz Moni
                      <Badge variant="outline" className="text-[10px]">
                        {activeEngine === "GEMINI" ? "Gemini" : "Local"}
                      </Badge>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {speaker.loading
                        ? "Generando voz natural..."
                        : speaker.speaking
                          ? speaker.lastEngine === "GEMINI_TTS"
                            ? "Hablando (Gemini TTS)..."
                            : "Hablando..."
                          : "Confirma o dime qué dato deseas modificar"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 px-2.5 text-xs gap-1"
                    onClick={() =>
                      speaker.speaking
                        ? speaker.stop()
                        : void speaker.speak(agentMessage, { preferGemini: geminiEnabled })
                    }
                    aria-label={speaker.speaking ? "Detener voz del agente" : "Escuchar resumen"}
                  >
                    {speaker.speaking ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        Detener
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        Escuchar
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => {
                      const next = !speaker.autoSpeak;
                      speaker.setAutoSpeak(next);
                      if (!next) speaker.stop();
                    }}
                    title={speaker.autoSpeak ? "Desactivar voz automática" : "Activar voz automática"}
                    aria-label={
                      speaker.autoSpeak ? "Desactivar voz automática" : "Activar voz automática"
                    }
                  >
                    {speaker.autoSpeak ? (
                      <Volume2 className="h-4 w-4 text-primary" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-muted-foreground" />
                    )}
                  </Button>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-foreground font-medium">
                “{agentMessage}”
              </p>

              {lastUserReply && (
                <p className="text-xs text-muted-foreground">
                  Tu respuesta: <span className="italic text-foreground">“{lastUserReply}”</span>
                </p>
              )}

              {/* Conversational Voice & Quick Reply Controls */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center pt-1">
                {geminiEnabled && recorder.supported && (
                  <Button
                    type="button"
                    size="sm"
                    variant={followUpRecording ? "destructive" : "default"}
                    disabled={replyBusy || saving}
                    onClick={() => void handleFollowUpMicToggle()}
                    className="gap-1.5 shrink-0 min-h-9"
                  >
                    {replyBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : followUpRecording ? (
                      <Square className="h-3.5 w-3.5 fill-current" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                    {followUpRecording
                      ? `Enviando (${formatDuration(recorder.durationMs)})`
                      : "Responder por voz"}
                  </Button>
                )}

                <div className="flex flex-1 items-center gap-1.5">
                  <Input
                    value={replyTextInput}
                    onChange={(e) => setReplyTextInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && replyTextInput.trim()) {
                        e.preventDefault();
                        void submitAgentFollowUp({ replyText: replyTextInput });
                      }
                    }}
                    placeholder='Ej: "Usa FIC1", "Cambia a 600" o "Sí, guárdalo"'
                    className="h-9 text-xs bg-background"
                    disabled={replyBusy || saving}
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="secondary"
                    className="h-9 w-9 shrink-0"
                    disabled={replyBusy || saving || !replyTextInput.trim()}
                    onClick={() => void submitAgentFollowUp({ replyText: replyTextInput })}
                    aria-label="Enviar respuesta al agente"
                  >
                    {replyBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>

            {/* Transcript & global confidence header */}
            <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Texto dictado original
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant={confidenceBadgeVariant(draft.confidenceLevel)}>
                    Confianza {draft.confidenceLevel} ({Math.round(draft.overallConfidence * 100)}%)
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetToCapture}
                    className="h-7 px-2 text-xs"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Volver a dictar
                  </Button>
                </div>
              </div>
              <p className="text-sm italic text-foreground">&ldquo;{draft.originalTranscript}&rdquo;</p>
            </div>

            {fallbackNotice && (
              <Alert>
                <AlertDescription className="text-xs">{fallbackNotice}</AlertDescription>
              </Alert>
            )}

            {/* Ambiguity resolution chips */}
            {draft.ambiguities.length > 0 && (
              <Alert variant="warning">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle className="text-xs">Ambigüedad detectada — elige una opción</AlertTitle>
                <AlertDescription className="space-y-2 pt-1">
                  {draft.ambiguities.map((amb, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <p className="text-xs">{amb.message}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {amb.options.map((opt) => (
                          <Button
                            key={opt.value}
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 text-xs"
                            onClick={() => {
                              if (amb.field === "operationType") {
                                setOperationType(opt.value as VoiceOperationType);
                              } else if (amb.field === "source") {
                                setSourceVal(opt.value);
                              } else if (amb.field === "destination") {
                                setDestVal(opt.value);
                              }
                            }}
                          >
                            {opt.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                </AlertDescription>
              </Alert>
            )}

            {/* Warnings */}
            {draft.warnings.length > 0 && (
              <div className="rounded-lg border border-amber-300/60 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                {draft.warnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {/* Planned suggestion toggle */}
            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3">
              <div>
                <Label htmlFor="voice-planned-switch" className="text-sm font-medium">
                  Guardar como movimiento proyectado
                </Label>
                <p className="text-xs text-muted-foreground">
                  {draft.isPlannedSuggestion
                    ? "Detectamos una fecha o frase futura y sugerimos registrarlo como proyectado."
                    : "Actívalo si aún no ocurrió y deseas proyectarlo."}
                </p>
              </div>
              <Switch
                id="voice-planned-switch"
                checked={saveAsPlanned}
                onCheckedChange={setSaveAsPlanned}
              />
            </div>

            {/* Editable fields */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="v-op">Tipo</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {Math.round(draft.fieldConfidence.operationType * 100)}%
                  </span>
                </div>
                <Select
                  value={operationType}
                  onValueChange={(v) => setOperationType(v as VoiceOperationType)}
                >
                  <SelectTrigger
                    id="v-op"
                    className={
                      draft.missingFields.includes("operationType")
                        ? "border-amber-500 ring-1 ring-amber-500"
                        : ""
                    }
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GASTO">Gasto</SelectItem>
                    <SelectItem value="INGRESO">Ingreso</SelectItem>
                    <SelectItem value="PAGO_TARJETA">Pago de tarjeta</SelectItem>
                    <SelectItem value="TRANSFERENCIA">Transferencia</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="v-date">Fecha</Label>
                  <span className="text-[11px] text-muted-foreground">
                    {draft.dateExplicit ? "Detectada" : "Hoy (por defecto)"}
                  </span>
                </div>
                <Input
                  id="v-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="v-amount">Monto</Label>
                  {draft.missingFields.includes("amountCents") && (
                    <Badge variant="destructive" className="text-[10px]">
                      Faltante
                    </Badge>
                  )}
                </div>
                <Input
                  id="v-amount"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className={
                    draft.missingFields.includes("amountCents")
                      ? "border-destructive ring-1 ring-destructive"
                      : ""
                  }
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="v-curr">Moneda</Label>
                  {draft.currencyInferred && (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400">Inferida</span>
                  )}
                </div>
                <Select value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                  <SelectTrigger id="v-curr">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="HNL">Lempiras (L / HNL)</SelectItem>
                    <SelectItem value="USD">Dólares ($ / USD)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {needsSource && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="v-src">
                      {operationType === "GASTO" ? "Cuenta o tarjeta" : "Cuenta origen"}
                    </Label>
                    {sourceVal === "NONE" && (
                      <Badge variant="warning" className="text-[10px]">
                        Faltante
                      </Badge>
                    )}
                  </div>
                  <Select value={sourceVal} onValueChange={setSourceVal}>
                    <SelectTrigger
                      id="v-src"
                      className={sourceVal === "NONE" ? "border-amber-500 ring-1 ring-amber-500" : ""}
                    >
                      <SelectValue placeholder="Selecciona origen" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={encodeEntityValue("ACCOUNT", a.id)}>
                          Cuenta: {a.name} ({a.currency})
                        </SelectItem>
                      ))}
                      {operationType === "GASTO" &&
                        cards.map((c) => (
                          <SelectItem key={c.id} value={encodeEntityValue("CARD", c.id)}>
                            Tarjeta: {c.name} ({c.bank})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {needsDestination && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="v-dst">
                      {operationType === "PAGO_TARJETA" ? "Tarjeta destino" : "Cuenta destino"}
                    </Label>
                    {destVal === "NONE" && (
                      <Badge variant="warning" className="text-[10px]">
                        Faltante
                      </Badge>
                    )}
                  </div>
                  <Select value={destVal} onValueChange={setDestVal}>
                    <SelectTrigger
                      id="v-dst"
                      className={destVal === "NONE" ? "border-amber-500 ring-1 ring-amber-500" : ""}
                    >
                      <SelectValue placeholder="Selecciona destino" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona...</SelectItem>
                      {operationType !== "PAGO_TARJETA" &&
                        accounts.map((a) => (
                          <SelectItem key={a.id} value={encodeEntityValue("ACCOUNT", a.id)}>
                            Cuenta: {a.name} ({a.currency})
                          </SelectItem>
                        ))}
                      {operationType === "PAGO_TARJETA" &&
                        cards.map((c) => (
                          <SelectItem key={c.id} value={encodeEntityValue("CARD", c.id)}>
                            Tarjeta: {c.name} ({c.bank})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {needsCategory && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="v-cat">Categoría</Label>
                    {draft.missingFields.includes("categoryId") && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400">
                        Sugerida
                      </span>
                    )}
                  </div>
                  <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger id="v-cat">
                      <SelectValue placeholder="Selecciona categoría" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Selecciona categoría...</SelectItem>
                      {filteredCategories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="v-desc">Descripción</Label>
              <Input
                id="v-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </div>

            {confirmErrors.length > 0 && (
              <Alert variant="destructive">
                <AlertDescription>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs">
                    {confirmErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetToCapture();
                  onOpenChange(false);
                }}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={saving} className="min-h-11 sm:min-h-10 gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {saving
                  ? "Guardando..."
                  : saveAsPlanned
                    ? "Confirmar proyectado"
                    : "Confirmar y guardar"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
