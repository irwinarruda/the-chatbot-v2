import type { TranscribeAudioDTO } from "~/modules/chat/domain/speech-to-text";

export interface SpeechToTextGateway {
  transcribe(dto: TranscribeAudioDTO): Promise<string>;
}
