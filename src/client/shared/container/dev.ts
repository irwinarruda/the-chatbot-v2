import { CookiePrefsGateway } from "~/client/shared/app/gateways/CookiePrefsGateway";
import { StorageMonetaryPrivacyGateway } from "~/client/shared/app/gateways/StorageMonetaryPrivacyGateway";
import { container } from "~/client/shared/container";
import { TestArtifactRepository } from "~/modules/artifacts/client/app/repositories/TestArtifactRepository";
import { TestSpreadsheetPickerGateway } from "~/modules/cash-flow/client/app/gateways/TestSpreadsheetPickerGateway";
import { TestCashFlowRepository } from "~/modules/cash-flow/client/app/repositories/TestCashFlowRepository";
import { TestMonthlyExpenseRepository } from "~/modules/cash-flow/client/app/repositories/TestMonthlyExpenseRepository";
import { BrowserAudioInputGateway } from "~/modules/chat/client/app/gateways/BrowserAudioInputGateway";
import { BrowserAudioRecordingGateway } from "~/modules/chat/client/app/gateways/BrowserAudioRecordingGateway";
import { TestChatRepository } from "~/modules/chat/client/app/repositories/TestChatRepository";
import { TestSessionRepository } from "~/modules/identity/client/app/repositories/TestSessionRepository";
import { TestKanbanRepository } from "~/modules/kanban/client/app/repositories/TestKanbanRepository";
import { TestConnectedAppRepository } from "~/modules/mcp/client/app/repositories/TestConnectedAppRepository";
import { TestOAuthConsentRepository } from "~/modules/mcp/client/app/repositories/TestOAuthConsentRepository";
import { TestNoteRepository } from "~/modules/notes/client/app/repositories/TestNoteRepository";
import { TestTodoRepository } from "~/modules/todos/client/app/repositories/TestTodoRepository";

export function bootstrapDevContainer(currentPath: () => string) {
  container.register(
    "ISessionRepository",
    new TestSessionRepository(currentPath),
  );
  container.register("IPrefsGateway", new CookiePrefsGateway());
  container.register(
    "IMonetaryPrivacyGateway",
    new StorageMonetaryPrivacyGateway(),
  );
  container.register("ICashFlowRepository", new TestCashFlowRepository());
  container.register(
    "ISpreadsheetPickerGateway",
    new TestSpreadsheetPickerGateway(),
  );
  container.register(
    "IMonthlyExpenseRepository",
    new TestMonthlyExpenseRepository(),
  );
  container.register("IChatRepository", new TestChatRepository());
  container.register("IAudioInputGateway", new BrowserAudioInputGateway());
  container.register(
    "IAudioRecordingGateway",
    new BrowserAudioRecordingGateway(),
  );
  container.register("INoteRepository", new TestNoteRepository());
  container.register("ITodoRepository", new TestTodoRepository());
  container.register("IKanbanRepository", new TestKanbanRepository());
  container.register("IArtifactRepository", new TestArtifactRepository());
  container.register(
    "IOAuthConsentRepository",
    new TestOAuthConsentRepository(),
  );
  container.register(
    "IConnectedAppRepository",
    new TestConnectedAppRepository(),
  );
}
