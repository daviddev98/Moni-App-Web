import type { VoiceCommandParserAdapter } from "@/application/ports/voice-command-parser";
import {
  parseSpanishVoiceCommand,
  type ParsedVoiceCommand,
  type VoiceParseInput,
} from "@/domain/voice/voice-command";

export class DeterministicSpanishVoiceParser implements VoiceCommandParserAdapter {
  readonly source = "DETERMINISTIC" as const;

  async parse(input: VoiceParseInput): Promise<ParsedVoiceCommand> {
    return parseSpanishVoiceCommand(input);
  }
}
