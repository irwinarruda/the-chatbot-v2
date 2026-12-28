import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { type AppServices, useApp } from "~/client/shared/stores/app";
import { ChatScreen } from "~/modules/chat/client/screens/ChatScreen";

const virtualizerHarness = vi.hoisted(() => ({
  options: undefined as
    | {
        getItemKey(index: number): string;
      }
    | undefined,
  measure: vi.fn(),
  measureElement: vi.fn(),
  scrollToIndex: vi.fn(),
}));

const chatState = vi.hoisted(() => ({
  currentUser: { name: "Irwin" },
  chatMessages: [
    {
      id: "user-message",
      type: "text",
      userType: "user",
      text: "Hello",
      createdAt: "2026-07-31T12:00:00.000Z",
    },
  ],
  chatInput: "",
  chatResponseProgress: undefined as
    | {
        rounds: Array<{
          round: number;
          reasoning: Array<{ contentIndex: number; text: string }>;
          tools: [];
        }>;
      }
    | undefined,
  currentModel: {
    provider: "openai-codex",
    model: "gpt-5.6-sol",
  },
  availableModels: [
    { provider: "openai-codex", model: "gpt-5.6-sol" },
    { provider: "zai-coding-cn", model: "glm-5.2" },
  ],
  reasoningEffort: "high",
  supportedReasoningEfforts: ["off", "low", "medium", "high", "max"],
  chatError: undefined as string | undefined,
  hasOlderChatMessages: false,
  isLoadingOlderChatMessages: false,
  hasLoadedOlderChatMessages: false,
  isChatBootstrapping: false,
  isChatSubmitting: true,
  audioInputOptions: [],
  selectedAudioInputId: "",
  isRecording: false,
  recordingDuration: 0,
  canSendChatInput: false,
  canSelectAudioInput: false,
  setChatInput: vi.fn(),
  clearChatError: vi.fn(),
  bootstrapChat: vi.fn(() => Promise.resolve("ready")),
  refreshChat: vi.fn(),
  loadOlderChatMessages: vi.fn(),
  syncAudioInputs: vi.fn(),
  watchAudioInputs: vi.fn(() => vi.fn()),
  selectAudioInput: vi.fn(),
  sendChatInput: vi.fn(),
  setModel: vi.fn(),
  setReasoningEffort: vi.fn(),
  sendButtonReply: vi.fn(),
  startRecording: vi.fn(),
  resetRecording: vi.fn(),
  resetChat: vi.fn(),
  stopRecording: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: vi.fn((options: { getItemKey(index: number): string }) => {
    virtualizerHarness.options = options;
    return {
      getTotalSize: () => 240,
      getVirtualItems: () => [
        {
          index: 0,
          key: "user-message",
          start: 0,
          size: 60,
          end: 60,
          lane: 0,
        },
        {
          index: 1,
          key: "assistant-progress",
          start: 60,
          size: 180,
          end: 240,
          lane: 0,
        },
      ],
      measure: virtualizerHarness.measure,
      measureElement: virtualizerHarness.measureElement,
      scrollToIndex: virtualizerHarness.scrollToIndex,
    };
  }),
}));

vi.mock("~/client/shared/components/terminal/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/stores/app", async () => {
  const { create } = await import("zustand");
  return { useApp: create(() => chatState) };
});

function changeChat(change: Partial<typeof chatState>) {
  act(() => useApp.setState(change as Partial<AppServices>));
}

describe("ChatScreen", () => {
  beforeEach(() => {
    useApp.setState(chatState as unknown as AppServices, true);
    chatState.chatInput = "";
    chatState.chatResponseProgress = undefined;
    chatState.isChatSubmitting = true;
    chatState.chatError = undefined;
    chatState.hasOlderChatMessages = false;
    chatState.isLoadingOlderChatMessages = false;
    chatState.hasLoadedOlderChatMessages = false;
    chatState.loadOlderChatMessages.mockClear();
    chatState.setModel.mockClear();
    virtualizerHarness.options = undefined;
    virtualizerHarness.measure.mockClear();
    virtualizerHarness.measureElement.mockClear();
    virtualizerHarness.scrollToIndex.mockClear();
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });

  test("preserves measured message sizes while progress and composer state change", () => {
    render(<ChatScreen />);

    changeChat({
      chatResponseProgress: {
        rounds: [
          {
            round: 1,
            reasoning: [{ contentIndex: 0, text: "Checking transactions" }],
            tools: [],
          },
        ],
      },
    });
    changeChat({ chatInput: "x" });

    expect(virtualizerHarness.measure).not.toHaveBeenCalled();
    expect(virtualizerHarness.measureElement).toHaveBeenCalled();
    expect(virtualizerHarness.options?.getItemKey(0)).toBe("user-message");
    expect(virtualizerHarness.options?.getItemKey(1)).toBe(
      "assistant-progress",
    );
  });

  test("changes models from the accessible composer picker", () => {
    chatState.isChatSubmitting = false;
    render(<ChatScreen />);

    expect(
      screen.getByRole("option", { name: "gpt-5.6-sol" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "openai-codex/gpt-5.6-sol" }),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("AI model"), {
      target: { value: "glm-5.2" },
    });

    expect(chatState.setModel).toHaveBeenCalledWith({
      provider: "zai-coding-cn",
      model: "glm-5.2",
    });
  });

  test("loads older messages from the button and keeps focus when it goes away", () => {
    chatState.hasOlderChatMessages = true;
    render(<ChatScreen />);
    const messages = screen.getByRole("region", { name: "Messages" });
    const [status] = within(messages).getAllByRole("status");
    expect(status).toBeEmptyDOMElement();
    const button = screen.getByRole("button", { name: "Load older messages" });
    button.focus();
    fireEvent.click(button);
    expect(chatState.loadOlderChatMessages).toHaveBeenCalledTimes(1);

    changeChat({ isLoadingOlderChatMessages: true });
    expect(status).toHaveTextContent("Loading older messages...");
    expect(button).toHaveFocus();

    changeChat({
      hasOlderChatMessages: false,
      isLoadingOlderChatMessages: false,
      hasLoadedOlderChatMessages: true,
    });
    expect(status).toBeInTheDocument();
    expect(status).toHaveTextContent("Older messages loaded");
    expect(button).not.toBeInTheDocument();
    expect(document.activeElement).toContainElement(screen.getByText("Hello"));
    expect(document.body).not.toHaveFocus();
  });

  test("shows the day of the first message while older ones are not loaded", () => {
    chatState.hasOlderChatMessages = true;

    render(<ChatScreen />);

    expect(screen.getByText("Friday, July 31")).toBeInTheDocument();
  });

  test.each([
    { move: "up near the top", from: 900, to: 700, error: undefined, loads: 1 },
    {
      move: "up far from the top",
      from: 3000,
      to: 2000,
      error: undefined,
      loads: 0,
    },
    {
      move: "down near the top",
      from: 100,
      to: 700,
      error: undefined,
      loads: 0,
    },
    {
      move: "up after a failure",
      from: 900,
      to: 700,
      error: "loadingOlder",
      loads: 0,
    },
    {
      move: "up with an unrelated error",
      from: 900,
      to: 700,
      error: "microphone",
      loads: 1,
    },
  ])("scrolling $move asks for older messages $loads times", (scroll) => {
    chatState.hasOlderChatMessages = true;
    chatState.chatError = scroll.error;
    render(<ChatScreen />);
    const messages = screen.getByRole("region", { name: "Messages" });
    Object.defineProperties(messages, {
      clientHeight: { value: 400 },
      scrollHeight: { value: 5000 },
    });
    fireEvent.scroll(messages, { target: { scrollTop: scroll.from } });
    chatState.loadOlderChatMessages.mockClear();

    fireEvent.scroll(messages, { target: { scrollTop: scroll.to } });

    expect(chatState.loadOlderChatMessages).toHaveBeenCalledTimes(scroll.loads);
  });
});
