import { describe, expect, test, vi } from "vitest";
import { container } from "~/client/shared/container";
import { BrowserAudioInputGateway } from "~/modules/chat/client/app/gateways/BrowserAudioInputGateway";
import { BrowserAudioRecordingGateway } from "~/modules/chat/client/app/gateways/BrowserAudioRecordingGateway";
import type { StartAudioRecordingDTO } from "~/modules/chat/client/app/gateways/IAudioRecordingGateway";
import { createRecordingService } from "~/modules/chat/client/app/services/RecordingService";
import { createDeferred } from "~/tests/support/create-deferred";
import { createServiceStore } from "~/tests/support/create-service-store";

const browserAudioInputGateway = new BrowserAudioInputGateway();

const browserAudioRecordingGateway = new BrowserAudioRecordingGateway();

describe("recordingSlice", () => {
  test("reset ignores pending microphone permission and late recorder callbacks", async () => {
    const permission = createDeferred<boolean>();
    let callbacks: StartAudioRecordingDTO | undefined;
    const recording = {
      start: vi.fn((dto: StartAudioRecordingDTO) => {
        callbacks = dto;
        return permission.promise;
      }),
      stop: vi.fn(),
      isActive: () => false,
    };
    const sendChatAudio = vi.fn(async () => {});
    container.register("IAudioInputGateway", browserAudioInputGateway);
    container.register("IAudioRecordingGateway", recording);
    const store = createServiceStore(createRecordingService, () => ({
      isChatSubmitting: false,
      sendChatAudio,
    }));
    const starting = store.getState().startRecording();
    store.getState().resetRecording();
    callbacks?.onTick(10);
    callbacks?.onEmptyRecording();
    await callbacks?.onRecorded({ blob: new Blob(["audio"]), url: "blob:old" });
    permission.resolve(true);
    await starting;
    expect(recording.stop).toHaveBeenCalledWith(false);
    expect(sendChatAudio).not.toHaveBeenCalled();
    expect(store.getState().chatError).toBeUndefined();
    expect(store.getState()).toMatchObject({
      isRecording: false,
      recordingDuration: 0,
    });
  });

  test("a cancelled device lookup cannot overwrite the next session's selected device", async () => {
    const devices =
      createDeferred<
        Awaited<ReturnType<typeof browserAudioInputGateway.listAudioInputs>>
      >();
    const inputs = Object.assign(new BrowserAudioInputGateway(), {
      listAudioInputs: () => devices.promise,
      storeDeviceId: vi.fn(),
    });
    container.register("IAudioInputGateway", inputs);
    container.register("IAudioRecordingGateway", browserAudioRecordingGateway);
    const store = createServiceStore(createRecordingService, () => ({
      isChatSubmitting: false,
      async sendChatAudio() {},
    }));
    const loading = store.getState().syncAudioInputs();
    store.getState().resetRecording();
    await store.getState().selectAudioInput("new-device");
    devices.resolve([]);
    await loading;
    expect(store.getState().selectedAudioInputId).toBe("new-device");
  });
});
