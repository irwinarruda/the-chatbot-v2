import { create, type StateCreator, type StoreApi } from "zustand";
import { composeServices } from "~/client/libs/zustand/composeServices";
import { computed } from "~/client/libs/zustand/computed";
import {
  createPrefsService,
  type PrefsService,
} from "~/client/shared/app/services/PrefsService";
import {
  createPrivacyService,
  type PrivacyService,
} from "~/client/shared/app/services/PrivacyService";
import {
  type ArtifactService,
  createArtifactService,
} from "~/modules/artifacts/client/app/services/ArtifactService";
import {
  type CashFlowService,
  createCashFlowService,
} from "~/modules/cash-flow/client/app/services/CashFlowService";
import {
  createMonthlyExpenseService,
  type MonthlyExpenseService,
} from "~/modules/cash-flow/client/app/services/MonthlyExpenseService";
import {
  type ChatService,
  createChatService,
} from "~/modules/chat/client/app/services/ChatService";
import {
  createRecordingService,
  type RecordingService,
} from "~/modules/chat/client/app/services/RecordingService";
import {
  createSessionService,
  type SessionService,
} from "~/modules/identity/client/app/services/SessionService";
import {
  createKanbanService,
  type KanbanService,
} from "~/modules/kanban/client/app/services/KanbanService";
import {
  type ConnectedAppService,
  createConnectedAppService,
} from "~/modules/mcp/client/app/services/ConnectedAppService";
import {
  createOAuthConsentService,
  type OAuthConsentService,
} from "~/modules/mcp/client/app/services/OAuthConsentService";
import {
  createNoteService,
  type NoteService,
} from "~/modules/notes/client/app/services/NoteService";
import {
  createTodoService,
  type TodoService,
} from "~/modules/todos/client/app/services/TodoService";

export type AppServices = SessionService &
  ArtifactService &
  CashFlowService &
  ChatService &
  MonthlyExpenseService &
  RecordingService &
  PrefsService &
  PrivacyService &
  NoteService &
  KanbanService &
  OAuthConsentService &
  ConnectedAppService &
  TodoService;

export type ServiceCreator<T> = StateCreator<AppServices, [], [], T>;
export type SetApp = StoreApi<AppServices>["setState"];

export const useApp = create<AppServices>()(
  computed((...args) =>
    composeServices(
      createSessionService(...args),
      createPrefsService(...args),
      createPrivacyService(...args),
      createCashFlowService(...args),
      createMonthlyExpenseService(...args),
      createChatService(...args),
      createRecordingService(...args),
      createNoteService(...args),
      createKanbanService(...args),
      createOAuthConsentService(...args),
      createConnectedAppService(...args),
      createTodoService(...args),
      createArtifactService(...args),
    ),
  ),
);
