import type { TranscribeAudioDTO } from "~/modules/chat/domain/speech-to-text";
import type { SpeechToTextGateway } from "./speech-to-text";

export class FixedSpeechToTextGateway implements SpeechToTextGateway {
  async transcribe(_dto: TranscribeAudioDTO): Promise<string> {
    return "This is a mock transcript for testing purposes.";
  }
}
