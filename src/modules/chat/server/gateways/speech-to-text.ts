import type { TranscribeAudioDTO } from "~/modules/chat/domain/speech-to-text";

export type SpeechToTextGateway = {
  transcribe(dto: TranscribeAudioDTO): Promise<string>;
};
