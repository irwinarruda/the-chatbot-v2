import { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import { CookiePrefsGateway } from "~/client/shared/app/gateways/CookiePrefsGateway";
import { StorageMonetaryPrivacyGateway } from "~/client/shared/app/gateways/StorageMonetaryPrivacyGateway";
import { container } from "~/client/shared/container";
import { ApiArtifactRepository } from "~/modules/artifacts/client/app/repositories/ApiArtifactRepository";
import { BrowserSpreadsheetPickerGateway } from "~/modules/cash-flow/client/app/gateways/BrowserSpreadsheetPickerGateway";
import { ApiCashFlowRepository } from "~/modules/cash-flow/client/app/repositories/ApiCashFlowRepository";
import { ApiMonthlyExpenseRepository } from "~/modules/cash-flow/client/app/repositories/ApiMonthlyExpenseRepository";
import { BrowserAudioInputGateway } from "~/modules/chat/client/app/gateways/BrowserAudioInputGateway";
import { BrowserAudioRecordingGateway } from "~/modules/chat/client/app/gateways/BrowserAudioRecordingGateway";
import { ApiChatRepository } from "~/modules/chat/client/app/repositories/ApiChatRepository";
import { ApiSessionRepository } from "~/modules/identity/client/app/repositories/ApiSessionRepository";
import { ApiKanbanRepository } from "~/modules/kanban/client/app/repositories/ApiKanbanRepository";
import { ApiConnectedAppRepository } from "~/modules/mcp/client/app/repositories/ApiConnectedAppRepository";
import { ApiOAuthConsentRepository } from "~/modules/mcp/client/app/repositories/ApiOAuthConsentRepository";
import { ApiNoteRepository } from "~/modules/notes/client/app/repositories/ApiNoteRepository";
import { ApiTodoRepository } from "~/modules/todos/client/app/repositories/ApiTodoRepository";

export function bootstrapAppContainer(input: { onUnauthorized: () => void }) {
  const client = new ApiClient(input.onUnauthorized);
  container.register("ISessionRepository", new ApiSessionRepository(client));
  container.register("IPrefsGateway", new CookiePrefsGateway());
  container.register(
    "IMonetaryPrivacyGateway",
    new StorageMonetaryPrivacyGateway(),
  );
  container.register("ICashFlowRepository", new ApiCashFlowRepository(client));
  container.register(
    "ISpreadsheetPickerGateway",
    new BrowserSpreadsheetPickerGateway(),
  );
  container.register(
    "IMonthlyExpenseRepository",
    new ApiMonthlyExpenseRepository(client),
  );
  container.register("IChatRepository", new ApiChatRepository(client));
  container.register("IAudioInputGateway", new BrowserAudioInputGateway());
  container.register(
    "IAudioRecordingGateway",
    new BrowserAudioRecordingGateway(),
  );
  container.register("INoteRepository", new ApiNoteRepository(client));
  container.register("ITodoRepository", new ApiTodoRepository(client));
  container.register("IKanbanRepository", new ApiKanbanRepository(client));
  container.register("IArtifactRepository", new ApiArtifactRepository(client));
  container.register(
    "IOAuthConsentRepository",
    new ApiOAuthConsentRepository(client),
  );
  container.register(
    "IConnectedAppRepository",
    new ApiConnectedAppRepository(client),
  );
}
