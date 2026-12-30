export const ChatErrorCode = {
  Loading: "loading",
  LoadingOlder: "loadingOlder",
  Sending: "sending",
  Unanswered: "unanswered",
  Microphone: "microphone",
} as const;
export type ChatErrorCode = ValueOf<typeof ChatErrorCode>;
