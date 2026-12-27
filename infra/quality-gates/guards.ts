export interface BehaviorGuard {
  pull: number;
  invariant: string;
  file: string;
  tests: string[];
}

export const BehaviorGuards = {
  "chat-tool-result-cap": {
    pull: 57,
    invariant: "A huge tool result is cut before it reaches the model",
    file: "tests/integration/chat/messaging-service.test.ts",
    tests: [
      "a chat that already holds a tool result larger than the model answers again",
    ],
  },
  "chat-ai-retry": {
    pull: 58,
    invariant: "A failed AI request is tried at most 3 times",
    file: "tests/server/chat/pi-ai-chat-gateway.test.ts",
    tests: [
      "asks again after a rate limit",
      "asks again after an outage",
      "asks again after a dropped connection",
      "asks again when the provider never starts answering",
      "gives up after the third failed attempt",
      "does not ask again when the credential is refused",
    ],
  },
  "chat-turn-deadline": {
    pull: 58,
    invariant: "A turn ends when the provider never answers",
    file: "tests/integration/chat/messaging-service.test.ts",
    tests: [
      "a provider that never answers ends the turn with an error message",
    ],
  },
  "chat-turn-history": {
    pull: 59,
    invariant: "A reply loads only the turns after the summary",
    file: "tests/integration/chat/turn-history.test.ts",
    tests: [
      "only the turns after the summary cursor are loaded, on both channels",
      "a WhatsApp turn does not read what the summary already covers",
    ],
  },
  "cash-flow-one-read": {
    pull: 60,
    invariant: "The dashboard and an edit read the spreadsheet once",
    file: "tests/integration/cash-flow/google-cash-flow-transfers.test.ts",
    tests: [
      "reads the journal, lists and balances of the right year in one request",
      "checks an edit against the same read that finds the row, and writes nothing when the check fails",
    ],
  },
  "cash-flow-no-wait": {
    pull: 60,
    invariant: "A refusal from Google is answered at once, never retried",
    file: "tests/integration/cash-flow/google-cash-flow-transfers.test.ts",
    tests: [
      "answers at once that Google is busy when it refuses to read for an edit",
      "never sends a write again after Google refuses it or its answer is lost",
    ],
  },
  "tool-round-shared-read": {
    pull: 60,
    invariant:
      "One chat round loads shared data once, at most 4 calls at a time",
    file: "tests/server/chat/tool-executor.test.ts",
    tests: [
      "loads what the records of a round share once, and again in the next round",
      "runs a batch of parallel-safe records together, at most four at a time",
    ],
  },
  "page-without-database": {
    pull: 62,
    invariant: "An app page opens while the database is still asleep",
    file: "tests/integration/identity/require-web-access.test.ts",
    tests: ["opens an app page while the database is still waking up"],
  },
  "user-one-query": {
    pull: 62,
    invariant: "A user and the Google credential are one query",
    file: "tests/integration/identity/user-repository.test.ts",
    tests: [
      "restores a user and the Google credential in one query from every lookup",
    ],
  },
  "chat-page-bound": {
    pull: 63,
    invariant: "The web chat opens with the newest 20 turns",
    file: "tests/integration/chat/chat-repository.test.ts",
    tests: [
      "a send answers with the newest page while the model still reads the whole chat",
    ],
  },
  "chat-page-client": {
    pull: 63,
    invariant: "The browser asks for older pages one at a time",
    file: "tests/client/chat/ChatPages.test.ts",
    tests: [
      "opens on the newest page and loads older ones until the first message",
      "asks for one older page at a time",
    ],
  },
  "list-reads": {
    pull: 64,
    invariant:
      "Lists leave documents in the database and never query once per row",
    file: "tests/integration/system/list-reads.test.ts",
    tests: [
      "a list leaves the note texts and artifact documents in the database",
      "a list asks the database the same number of times however long it is",
      "a chat page reads the same amount however long the chat is",
    ],
  },
  "note-excerpt": {
    pull: 64,
    invariant: "A listed note travels as a short excerpt",
    file: "tests/contracts/notes/note-dto.test.ts",
    tests: ["maps a listed note without its complete Markdown"],
  },
  "access-check-once": {
    pull: 65,
    invariant: "Access is checked once per page load",
    file: "tests/client/shared/AppShell.test.tsx",
    tests: [
      "remembers access only in the browser and only from a signed-in screen",
    ],
  },
  "kept-sections": {
    pull: 65,
    invariant: "A visited section shows its last data and redraws only changes",
    file: "tests/client/todos/TodoService.test.ts",
    tests: [
      "keeps the last todos on screen while they are fetched again and after a failure",
      "does not redraw the todos when fetching them again brings the same data",
    ],
  },
  "kept-board": {
    pull: 65,
    invariant: "The kanban board stays on screen while it is read again",
    file: "tests/client/kanban/KanbanService.test.ts",
    tests: [
      "keeps the board while it is fetched again and never drops an edit made meanwhile",
      "does not redraw the board when fetching it again brings the same data",
    ],
  },
  "instant-tick": {
    pull: 66,
    invariant: "A tick shows at once and never waits for another one",
    file: "tests/client/todos/TodoService.test.ts",
    tests: [
      "shows every tick at once and saves each one without waiting for the others",
    ],
  },
  "tick-deadline": {
    pull: 66,
    invariant: "A tick gives up when no answer comes",
    file: "tests/client/todos/ApiTodoRepository.test.ts",
    tests: ["gives up on a tick and on reading a todo when no answer comes"],
  },
  "kanban-small-answer": {
    pull: 67,
    invariant: "A card write answers with what changed and reads no board",
    file: "tests/server/kanban/kanban-service.test.ts",
    tests: ["answers a card write with that card and the positions it changed"],
  },
  "kanban-no-reread": {
    pull: 67,
    invariant: "The browser does not read the board again after a card write",
    file: "tests/client/kanban/KanbanService.test.ts",
    tests: [
      "does not read the board again after successful or rejected writes",
    ],
  },
  "long-todo-list": {
    pull: 68,
    invariant: "A list above 200 todos skips the rows off screen",
    file: "tests/client/todos/TodoScreen.test.tsx",
    tests: [
      "skips unseen rows of a very long list",
      "lays out every row of an ordinary list so its scroll position is exact",
    ],
  },
  "kanban-filter-typing": {
    pull: 68,
    invariant: "Typing in the kanban filter never waits for the cards",
    file: "tests/client/kanban/KanbanScreen.test.tsx",
    tests: [
      "shows typed search text before the cards are filtered and carries it into a card opened meanwhile",
    ],
  },
  "artifact-compiler-bun": {
    pull: 71,
    invariant: "Artifacts compile under Bun, not only under Node",
    file: "tests/server/artifacts/artifact-html-compiler.test.ts",
    tests: ["compiles a page under Bun, not only under Node"],
  },
} satisfies Record<string, BehaviorGuard>;
