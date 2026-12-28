import type { AudioInputOption } from "~/modules/chat/client/app/entities/AudioInputOption";

export interface IAudioInputGateway {
  listAudioInputs(): Promise<AudioInputOption[]>;
  resolveSelected(
    devices: AudioInputOption[],
    selectedDeviceId?: string,
  ): string;
  getStoredDeviceId(): string | undefined;
  storeDeviceId(deviceId: string): void;
  subscribeToDeviceChanges(callback: () => void): () => void;
}
