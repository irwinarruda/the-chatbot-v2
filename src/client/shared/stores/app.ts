import { create } from "zustand";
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

type OwnFields<Service> = Partial<Service> & {
  [Field in Exclude<keyof AppServices, keyof Service>]?: never;
};
export type SetOwn<Service> = (
  change: OwnFields<Service> | ((state: AppServices) => OwnFields<Service>),
) => void;
export type ServiceCreator<Service> = (
  set: SetOwn<Service>,
  get: () => AppServices,
) => Service;

export const useApp = create<AppServices>()(
  computed((set, get) =>
    composeServices(
      createSessionService(set, get),
      createPrefsService(set, get),
      createPrivacyService(set, get),
      createCashFlowService(set, get),
      createMonthlyExpenseService(set, get),
      createChatService(set, get),
      createRecordingService(set, get),
      createNoteService(set, get),
      createKanbanService(set, get),
      createOAuthConsentService(set, get),
      createConnectedAppService(set, get),
      createTodoService(set, get),
      createArtifactService(set, get),
    ),
  ),
);
