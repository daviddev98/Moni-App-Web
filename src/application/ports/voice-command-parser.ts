import type { ParsedVoiceCommand, VoiceParseInput } from "@/domain/voice/voice-command";

export interface VoiceCommandParserAdapter {
  readonly source: "DETERMINISTIC" | "LLM";
  parse(input: VoiceParseInput): Promise<ParsedVoiceCommand>;
}
