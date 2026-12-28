import { ArrowUp, Mic } from "lucide-react";
import {
  type ChangeEvent,
  type KeyboardEvent,
  type SubmitEvent,
  useEffect,
  useRef,
} from "react";
import { Label } from "~/client/shared/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "~/client/shared/components/ui/native-select";
import { Textarea } from "~/client/shared/components/ui/textarea";
import { useDictionary } from "~/client/shared/hooks/useDictionary";
import { useApp } from "~/client/shared/stores/app";
import { isReasoningEffort } from "~/modules/chat/domain/reasoning-effort";
import { RecordingBar } from "./RecordingBar";
import { TooltipButton } from "./TooltipButton";

export function ChatComposer() {
  const { chatPage: t } = useDictionary();
  const chatInput = useApp((s) => s.chatInput);
  const canSendChatInput = useApp((s) => s.canSendChatInput);
  const isChatSubmitting = useApp((s) => s.isChatSubmitting);
  const isRecording = useApp((s) => s.isRecording);
  const setChatInput = useApp((s) => s.setChatInput);
  const sendChatInput = useApp((s) => s.sendChatInput);
  const startRecording = useApp((s) => s.startRecording);
  const inputElRef = useRef<HTMLTextAreaElement>(null);

  function onInputChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setChatInput(event.target.value);
    resizeInput(event.target);
  }

  async function onSend() {
    if (!canSendChatInput) return;
    if (inputElRef.current) inputElRef.current.style.height = "auto";
    await sendChatInput();
    inputElRef.current?.focus();
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSend();
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    void onSend();
  }

  useEffect(() => {
    const inputEl = inputElRef.current;
    if (!inputEl) return;
    resizeInput(inputEl);
  }, [chatInput]);

  if (isRecording) return <RecordingBar />;

  return (
    <form
      onSubmit={onSubmit}
      className="group/form mx-auto w-full max-w-2xl rounded-2xl border border-border bg-card p-2 shadow-scrim/10 shadow-sm transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-ring/60 focus-within:ring-3 focus-within:ring-ring/10"
    >
      <Label htmlFor="chat-message-input" className="sr-only">
        {t.placeholder}
      </Label>
      <div className="flex min-w-0 items-start gap-2 px-1.5">
        <Textarea
          id="chat-message-input"
          ref={inputElRef}
          rows={1}
          value={chatInput}
          onChange={onInputChange}
          onKeyDown={onInputKeyDown}
          placeholder={t.placeholder}
          enterKeyHint="send"
          autoComplete="off"
          className="max-h-40 min-h-12 min-w-0 resize-none appearance-none overflow-y-auto rounded-none border-0 bg-transparent px-0 py-2 pointer-fine:text-sm text-base text-foreground leading-6 caret-brand shadow-none ring-0 placeholder:text-muted-foreground focus-visible:border-0 focus-visible:shadow-none focus-visible:outline-none focus-visible:ring-0"
        />
      </div>

      <div className="mt-1 flex min-h-8 min-w-0 items-center gap-1.5">
        <div className="flex min-w-0 items-center gap-1">
          <ModelSelect />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ReasoningEffortSelect />
        </div>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5">
          <AudioInputSelect />
          <TooltipButton
            type="button"
            onClick={() => void startRecording()}
            disabled={isChatSubmitting}
            label={t.startRecording}
            variant="ghost"
            size="icon"
            className="pointer-fine:size-8 size-11 rounded-lg border border-transparent bg-transparent p-0 text-muted-foreground hover:border-brand/20 hover:bg-brand-soft hover:text-brand-text"
          >
            <Mic className="size-4" />
          </TooltipButton>
          <TooltipButton
            type="submit"
            disabled={!canSendChatInput}
            label={t.send}
            size="icon"
            className="pointer-fine:size-8 size-11 rounded-lg border border-brand/25 bg-primary p-0 text-primary-foreground shadow-brand/10 shadow-sm hover:bg-primary-hover hover:text-primary-foreground disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
          >
            <ArrowUp className="size-4" />
          </TooltipButton>
        </div>
      </div>
    </form>
  );
}

function ModelSelect() {
  const { chatPage: t } = useDictionary();
  const currentModel = useApp((s) => s.currentModel);
  const availableModels = useApp((s) => s.availableModels);
  const isChatSubmitting = useApp((s) => s.isChatSubmitting);
  const setModel = useApp((s) => s.setModel);

  function onModelChange(event: ChangeEvent<HTMLSelectElement>) {
    const selected = availableModels.find(
      (model) => model.model === event.target.value,
    );
    if (!selected) return;
    void setModel(selected);
  }

  return (
    <NativeSelect
      id="chat-model"
      size="sm"
      className="w-fit min-w-0 max-w-48 **:data-[slot=native-select-icon]:right-1.5 [&_[data-slot=native-select]]:field-sizing-content **:data-[slot=native-select-icon]:size-3 **:data-[slot=native-select-icon]:text-muted-foreground [&_[data-slot=native-select]]:h-11 pointer-fine:[&_[data-slot=native-select]]:h-7 [&_[data-slot=native-select]]:truncate [&_[data-slot=native-select]]:rounded-md [&_[data-slot=native-select]]:border-transparent [&_[data-slot=native-select]]:bg-transparent [&_[data-slot=native-select]]:py-0.5 [&_[data-slot=native-select]]:pr-6 [&_[data-slot=native-select]]:pl-2 [&_[data-slot=native-select]]:text-muted-foreground [&_[data-slot=native-select]]:text-sm pointer-fine:[&_[data-slot=native-select]]:text-xs [&_[data-slot=native-select]]:transition-colors [&_[data-slot=native-select]]:hover:border-border [&_[data-slot=native-select]]:hover:bg-accent [&_[data-slot=native-select]]:focus-visible:border-brand/40 [&_[data-slot=native-select]]:focus-visible:ring-0"
      value={currentModel?.model ?? ""}
      onChange={onModelChange}
      disabled={isChatSubmitting || availableModels.length === 0}
      aria-label={t.modelLabel}
    >
      {availableModels.map((model) => (
        <NativeSelectOption
          key={`${model.provider}/${model.model}`}
          value={model.model}
        >
          {model.model}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function ReasoningEffortSelect() {
  const { chatPage: t } = useDictionary();
  const reasoningEffort = useApp((s) => s.reasoningEffort);
  const supportedReasoningEfforts = useApp((s) => s.supportedReasoningEfforts);
  const isChatSubmitting = useApp((s) => s.isChatSubmitting);
  const setReasoningEffort = useApp((s) => s.setReasoningEffort);

  function onReasoningEffortChange(event: ChangeEvent<HTMLSelectElement>) {
    if (!isReasoningEffort(event.target.value)) return;
    void setReasoningEffort(event.target.value);
  }

  return (
    <NativeSelect
      id="chat-reasoning-effort"
      size="sm"
      className="w-fit **:data-[slot=native-select-icon]:right-1.5 [&_[data-slot=native-select]]:field-sizing-content **:data-[slot=native-select-icon]:size-3 **:data-[slot=native-select-icon]:text-muted-foreground [&_[data-slot=native-select]]:h-11 pointer-fine:[&_[data-slot=native-select]]:h-7 [&_[data-slot=native-select]]:rounded-md [&_[data-slot=native-select]]:border-transparent [&_[data-slot=native-select]]:bg-transparent [&_[data-slot=native-select]]:py-0.5 [&_[data-slot=native-select]]:pr-6 [&_[data-slot=native-select]]:pl-2 [&_[data-slot=native-select]]:text-muted-foreground [&_[data-slot=native-select]]:text-sm pointer-fine:[&_[data-slot=native-select]]:text-xs [&_[data-slot=native-select]]:transition-colors [&_[data-slot=native-select]]:hover:border-border [&_[data-slot=native-select]]:hover:bg-accent [&_[data-slot=native-select]]:focus-visible:border-brand/40 [&_[data-slot=native-select]]:focus-visible:ring-0"
      value={reasoningEffort}
      onChange={onReasoningEffortChange}
      disabled={isChatSubmitting}
      aria-label={t.reasoningEffortLabel}
    >
      {supportedReasoningEfforts.map((effort) => (
        <NativeSelectOption key={effort} value={effort}>
          {t.reasoningEffortShort} · {effort}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

function AudioInputSelect() {
  const { chatPage: t } = useDictionary();
  const audioInputOptions = useApp((s) => s.audioInputOptions);
  const selectedAudioInputId = useApp((s) => s.selectedAudioInputId);
  const canSelectAudioInput = useApp((s) => s.canSelectAudioInput);
  const selectAudioInput = useApp((s) => s.selectAudioInput);

  function onAudioInputChange(event: ChangeEvent<HTMLSelectElement>) {
    void selectAudioInput(event.target.value);
  }

  if (audioInputOptions.length <= 1) return null;

  return (
    <div
      data-disabled={!canSelectAudioInput}
      className="relative hidden w-44 min-w-0 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 sm:block"
    >
      <Label htmlFor="chat-audio-input" className="sr-only">
        {t.audioInputLabel}
      </Label>
      <span
        className="pointer-events-none absolute top-1/2 left-2.5 z-10 inline-flex size-3 -translate-y-1/2 items-center justify-center text-muted-foreground"
        aria-hidden="true"
      >
        <Mic className="size-3" />
      </span>
      <NativeSelect
        id="chat-audio-input"
        size="sm"
        className="w-full **:data-[slot=native-select-icon]:right-2 **:data-[slot=native-select-icon]:size-3 **:data-[slot=native-select-icon]:text-muted-foreground [&_[data-slot=native-select]]:h-11 pointer-fine:[&_[data-slot=native-select]]:h-7 [&_[data-slot=native-select]]:rounded-md [&_[data-slot=native-select]]:border-transparent [&_[data-slot=native-select]]:bg-transparent [&_[data-slot=native-select]]:py-0.5 [&_[data-slot=native-select]]:pr-7 [&_[data-slot=native-select]]:pl-7 [&_[data-slot=native-select]]:font-mono [&_[data-slot=native-select]]:text-muted-foreground [&_[data-slot=native-select]]:text-sm pointer-fine:[&_[data-slot=native-select]]:text-xs [&_[data-slot=native-select]]:transition-colors [&_[data-slot=native-select]]:hover:border-border [&_[data-slot=native-select]]:hover:bg-accent [&_[data-slot=native-select]]:hover:text-accent-foreground [&_[data-slot=native-select]]:focus-visible:border-brand/40 [&_[data-slot=native-select]]:focus-visible:ring-0"
        value={selectedAudioInputId}
        onChange={onAudioInputChange}
        disabled={!canSelectAudioInput}
        aria-label={t.audioInputLabel}
      >
        {audioInputOptions.map((option) => (
          <NativeSelectOption key={option.deviceId} value={option.deviceId}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

function resizeInput(element: HTMLTextAreaElement) {
  element.style.height = "auto";
  element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
}
