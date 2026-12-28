export type StartAudioRecordingDTO = {
  audioInputDeviceId?: string;
  onTick: (duration: number) => void;
  onRecorded: (recording: { blob: Blob; url: string }) => Promise<void> | void;
  onEmptyRecording: () => void;
};

export interface IAudioRecordingGateway {
  start(dto: StartAudioRecordingDTO): Promise<boolean>;
  stop(shouldSend: boolean): void;
}
