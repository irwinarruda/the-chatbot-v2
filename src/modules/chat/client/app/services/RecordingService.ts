import { compute } from "~/client/libs/zustand/computed";
import { container } from "~/client/shared/container";
import type { ServiceCreator } from "~/client/shared/stores/app";
import type { AudioInputOption } from "~/modules/chat/client/app/entities/AudioInputOption";
import { ChatErrorCode } from "~/modules/chat/client/app/services/ChatService";

export interface RecordingService {
  audioInputOptions: AudioInputOption[];
  selectedAudioInputId: string;
  isRecording: boolean;
  recordingDuration: number;
  canSelectAudioInput: boolean;
  syncAudioInputs: () => Promise<void>;
  watchAudioInputs: () => () => void;
  selectAudioInput: (deviceId: string) => Promise<void>;
  startRecording: () => Promise<void>;
  resetRecording: () => void;
  stopRecording: (shouldSend: boolean) => void;
}

const idleRecordingState = {
  audioInputOptions: [],
  selectedAudioInputId: "",
  isRecording: false,
  recordingDuration: 0,
};

export const createRecordingService: ServiceCreator<RecordingService> = (
  set,
  get,
) => {
  let generation = 0;
  let devicesRequest = 0;
  let isStarting = false;
  return {
    ...idleRecordingState,
    ...compute(get, (state) => ({
      canSelectAudioInput:
        state.audioInputOptions.length >= 2 && !state.isRecording,
    })),
    resetRecording() {
      generation += 1;
      devicesRequest += 1;
      isStarting = false;
      container.get("IAudioRecordingGateway").stop(false);
      set(idleRecordingState);
    },
    watchAudioInputs() {
      const { syncAudioInputs } = get();
      void syncAudioInputs();
      return container
        .get("IAudioInputGateway")
        .subscribeToDeviceChanges(() => {
          void get().syncAudioInputs();
        });
    },
    async syncAudioInputs() {
      const request = ++devicesRequest;
      const audioInputGateway = container.get("IAudioInputGateway");
      const devices = await audioInputGateway.listAudioInputs();
      if (request !== devicesRequest) return;
      const { selectedAudioInputId } = get();
      const resolved = audioInputGateway.resolveSelected(
        devices,
        selectedAudioInputId || audioInputGateway.getStoredDeviceId(),
      );
      set({ audioInputOptions: devices, selectedAudioInputId: resolved });
    },
    async selectAudioInput(deviceId) {
      devicesRequest += 1;
      set({ selectedAudioInputId: deviceId });
      container.get("IAudioInputGateway").storeDeviceId(deviceId);
    },
    async startRecording() {
      const { selectedAudioInputId, isRecording, isChatSubmitting } = get();
      if (isStarting || isRecording || isChatSubmitting) return;
      const request = ++generation;
      isStarting = true;
      const recordingGateway = container.get("IAudioRecordingGateway");
      try {
        const hasStarted = await recordingGateway.start({
          audioInputDeviceId: selectedAudioInputId || undefined,
          onTick(duration) {
            if (request === generation) set({ recordingDuration: duration });
          },
          async onRecorded({ blob, url }) {
            if (request !== generation) return;
            const { sendChatAudio } = get();
            await sendChatAudio(blob, url);
          },
          onEmptyRecording() {
            if (request === generation)
              set({ chatError: ChatErrorCode.Sending });
          },
        });
        if (request !== generation || !hasStarted) return;
        set({ isRecording: true, recordingDuration: 0 });
        const { syncAudioInputs } = get();
        await syncAudioInputs();
      } catch {
        if (request !== generation) return;
        recordingGateway.stop(false);
        set({
          chatError: ChatErrorCode.Microphone,
          isRecording: false,
          recordingDuration: 0,
        });
      } finally {
        if (request === generation) isStarting = false;
      }
    },
    stopRecording(shouldSend) {
      if (!shouldSend) generation += 1;
      isStarting = false;
      container.get("IAudioRecordingGateway").stop(shouldSend);
      set({ isRecording: false, recordingDuration: 0 });
    },
  };
};
