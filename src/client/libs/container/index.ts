import type { IMonetaryPrivacyGateway } from "~/client/shared/app/gateways/IMonetaryPrivacyGateway";
import type { IPrefsGateway } from "~/client/shared/app/gateways/IPrefsGateway";
import type { IArtifactRepository } from "~/modules/artifacts/client/app/repositories/IArtifactRepository";
import type { ISpreadsheetPickerGateway } from "~/modules/cash-flow/client/app/gateways/ISpreadsheetPickerGateway";
import type { ICashFlowRepository } from "~/modules/cash-flow/client/app/repositories/ICashFlowRepository";
import type { IMonthlyExpenseRepository } from "~/modules/cash-flow/client/app/repositories/IMonthlyExpenseRepository";
import type { IAudioInputGateway } from "~/modules/chat/client/app/gateways/IAudioInputGateway";
import type { IAudioRecordingGateway } from "~/modules/chat/client/app/gateways/IAudioRecordingGateway";
import type { IChatRepository } from "~/modules/chat/client/app/repositories/IChatRepository";
import type { ISessionRepository } from "~/modules/identity/client/app/repositories/ISessionRepository";
import type { IKanbanRepository } from "~/modules/kanban/client/app/repositories/IKanbanRepository";
import type { IConnectedAppRepository } from "~/modules/mcp/client/app/repositories/IConnectedAppRepository";
import type { IOAuthConsentRepository } from "~/modules/mcp/client/app/repositories/IOAuthConsentRepository";
import type { INoteRepository } from "~/modules/notes/client/app/repositories/INoteRepository";
import type { ITodoRepository } from "~/modules/todos/client/app/repositories/ITodoRepository";

export interface InjectableItems {
  ISessionRepository: ISessionRepository;
  IPrefsGateway: IPrefsGateway;
  IMonetaryPrivacyGateway: IMonetaryPrivacyGateway;
  ICashFlowRepository: ICashFlowRepository;
  ISpreadsheetPickerGateway: ISpreadsheetPickerGateway;
  IMonthlyExpenseRepository: IMonthlyExpenseRepository;
  IChatRepository: IChatRepository;
  IAudioInputGateway: IAudioInputGateway;
  IAudioRecordingGateway: IAudioRecordingGateway;
  INoteRepository: INoteRepository;
  ITodoRepository: ITodoRepository;
  IKanbanRepository: IKanbanRepository;
  IArtifactRepository: IArtifactRepository;
  IOAuthConsentRepository: IOAuthConsentRepository;
  IConnectedAppRepository: IConnectedAppRepository;
}

export function createContainer() {
  const items = new Map<keyof InjectableItems, unknown>();
  return {
    register<K extends keyof InjectableItems>(
      key: K,
      value: InjectableItems[K],
    ) {
      items.set(key, value);
    },
    get<K extends keyof InjectableItems>(key: K) {
      const item = items.get(key);
      if (item === undefined) {
        throw new Error(`No registration found for "${String(key)}".`);
      }
      return item as InjectableItems[K];
    },
  };
}
