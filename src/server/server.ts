import { registerAccountTools } from "~/modules/accounts/server/controllers/accounts.tools";
import { AccountsService } from "~/modules/accounts/server/services/accounts.service";
import { registerArtifactTools } from "~/modules/artifacts/server/controllers/artifacts.tools";
import { ArtifactRepository } from "~/modules/artifacts/server/repositories/artifact.repository";
import { ArtifactUploadTokenRepository } from "~/modules/artifacts/server/repositories/artifact-upload-token.repository";
import {
  ArtifactService,
  compileArtifactLazily,
} from "~/modules/artifacts/server/services/artifact.service";
import { registerCashFlowTools } from "~/modules/cash-flow/server/controllers/cash-flow.tools";
import type { CashFlowSpreadsheetGateway } from "~/modules/cash-flow/server/gateways/cash-flow-spreadsheet";
import { CashFlowSpreadsheetRepository } from "~/modules/cash-flow/server/repositories/cash-flow-spreadsheet.repository";
import { MonthlyExpenseRepository } from "~/modules/cash-flow/server/repositories/monthly-expense.repository";
import { CashFlowService } from "~/modules/cash-flow/server/services/cash-flow.service";
import { MonthlyExpenseService } from "~/modules/cash-flow/server/services/monthly-expense.service";
import { MonthlyExpensePaymentService } from "~/modules/cash-flow/server/services/monthly-expense-payment.service";
import { TransactionClassifierService } from "~/modules/cash-flow/server/services/transaction-classifier.service";
import { TransactionEntryService } from "~/modules/cash-flow/server/services/transaction-entry.service";
import { registerChatTools } from "~/modules/chat/server/controllers/chat.tools";
import type { AiChatGateway } from "~/modules/chat/server/gateways/ai-chat";
import type { SpeechToTextGateway } from "~/modules/chat/server/gateways/speech-to-text";
import type { StorageGateway } from "~/modules/chat/server/gateways/storage";
import type { WebMessagingGateway } from "~/modules/chat/server/gateways/web-messaging";
import type { WhatsAppMessagingGateway } from "~/modules/chat/server/gateways/whatsapp-messaging";
import { AiModelPreferenceRepository } from "~/modules/chat/server/repositories/ai-model-preference.repository";
import { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import { AiAgentService } from "~/modules/chat/server/services/ai-agent.service";
import { AiModelService } from "~/modules/chat/server/services/ai-model.service";
import { ChatCommandService } from "~/modules/chat/server/services/chat-command.service";
import { ChatContextService } from "~/modules/chat/server/services/chat-context.service";
import { ChatDeliveryService } from "~/modules/chat/server/services/chat-delivery.service";
import { MessagingService } from "~/modules/chat/server/services/messaging.service";
import { ToolExecutor } from "~/modules/chat/server/services/tool-executor.service";
import { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import type { AuthGateway } from "~/modules/identity/server/gateways/auth";
import { GoogleAuthChallengeRepository } from "~/modules/identity/server/repositories/google-auth-challenge.repository";
import { UserRepository } from "~/modules/identity/server/repositories/user.repository";
import { AuthService } from "~/modules/identity/server/services/auth.service";
import { GoogleCredentialEncryptionService } from "~/modules/identity/server/utils/google-credential-encryption";
import { Jwt } from "~/modules/identity/server/utils/jwt";
import { registerKanbanTools } from "~/modules/kanban/server/controllers/kanban.tools";
import { KanbanRepository } from "~/modules/kanban/server/repositories/kanban.repository";
import { KanbanService } from "~/modules/kanban/server/services/kanban.service";
import { McpOAuthRepository } from "~/modules/mcp/server/repositories/mcp-oauth.repository";
import { McpService } from "~/modules/mcp/server/services/mcp.service";
import { McpOAuthService } from "~/modules/mcp/server/services/mcp-oauth.service";
import { registerNoteTools } from "~/modules/notes/server/controllers/notes.tools";
import { NoteRepository } from "~/modules/notes/server/repositories/note.repository";
import { NoteService } from "~/modules/notes/server/services/note.service";
import type { MigrationsGateway } from "~/modules/system/server/gateways/migrations";
import { DatabaseStatusRepository } from "~/modules/system/server/repositories/database-status.repository";
import { MigrationService } from "~/modules/system/server/services/migration.service";
import { StatusService } from "~/modules/system/server/services/status.service";
import { registerTodoTools } from "~/modules/todos/server/controllers/todos.tools";
import { TodoRepository } from "~/modules/todos/server/repositories/todo.repository";
import { TodoService } from "~/modules/todos/server/services/todo.service";
import type { Config } from "~/server/shared/config/config";
import type { DatabaseGateway } from "~/server/shared/database/database";
import type { LoggerGateway } from "~/server/shared/gateways/logger";

export interface ServerGateways {
  database: DatabaseGateway;
  aiChat: AiChatGateway;
  cashFlowSpreadsheet: CashFlowSpreadsheetGateway;
  googleAuth: AuthGateway;
  logger: LoggerGateway;
  migrations: MigrationsGateway;
  speechToText: SpeechToTextGateway;
  storage: StorageGateway;
  webMessaging: WebMessagingGateway;
  whatsAppMessaging: WhatsAppMessagingGateway;
}

export interface ServerOptions {
  isDevelopment: boolean;
  clock: () => Date;
}

export type Server = ReturnType<typeof createServer>;

export function createServer(
  config: Config,
  gateways: ServerGateways,
  options: ServerOptions,
) {
  const {
    database,
    aiChat,
    cashFlowSpreadsheet,
    googleAuth,
    logger,
    migrations,
    speechToText,
    storage,
    webMessaging,
    whatsAppMessaging,
  } = gateways;
  const { isDevelopment, clock } = options;
  const users = new UserRepository(
    database,
    new GoogleCredentialEncryptionService(config.credentialEncryption.key),
  );
  const auth = new AuthService(
    database,
    users,
    new GoogleAuthChallengeRepository(database),
    new Jwt(config.jwt),
    googleAuth,
    clock,
  );
  const chats = new ChatRepository(database);
  const aiModels = new AiModelService(
    new AiModelPreferenceRepository(database),
    aiChat,
  );
  const delivery = new ChatDeliveryService(
    chats,
    whatsAppMessaging,
    webMessaging,
  );
  const context = new ChatContextService(chats, aiChat, logger);
  const accounts = new AccountsService(auth, chats, delivery, clock);
  const todos = new TodoService(new TodoRepository(database), chats);
  const kanban = new KanbanService(
    database,
    new KanbanRepository(database),
    clock,
  );
  const notes = new NoteService(new NoteRepository(database), aiModels);
  const monthlyExpenses = new MonthlyExpenseService(
    new MonthlyExpenseRepository(database),
    clock,
  );
  const cashFlow = new CashFlowService(
    new CashFlowSpreadsheetRepository(database),
    auth,
    cashFlowSpreadsheet,
    config.googleSheets,
    clock,
  );
  const monthlyExpensePayments = new MonthlyExpensePaymentService(
    monthlyExpenses,
    cashFlow,
  );
  const artifacts = new ArtifactService(
    new ArtifactRepository(database),
    new ArtifactUploadTokenRepository(database),
    compileArtifactLazily,
    clock,
  );
  const toolRouter = new ToolRouter(auth);
  registerChatTools(toolRouter, clock);
  registerCashFlowTools(
    toolRouter,
    cashFlow,
    monthlyExpenses,
    monthlyExpensePayments,
    new TransactionEntryService(
      cashFlow,
      monthlyExpenses,
      new TransactionClassifierService(aiChat, logger),
    ),
    clock,
  );
  registerTodoTools(toolRouter, todos);
  registerKanbanTools(toolRouter, kanban);
  registerNoteTools(toolRouter, notes);
  registerAccountTools(toolRouter, accounts);
  registerArtifactTools(toolRouter, artifacts);
  const tools = new ToolExecutor(
    toolRouter.tools.filter((tool) => !tool.external?.isExternalOnly),
    logger,
  );
  const externalTools = new ToolExecutor(
    toolRouter.tools.filter((tool) => tool.external),
    logger,
  );
  const commands = new ChatCommandService(
    database,
    chats,
    delivery,
    context,
    aiModels,
  );
  const agent = new AiAgentService(
    database,
    chats,
    delivery,
    context,
    aiModels,
    aiChat,
    tools,
  );
  const messaging = new MessagingService(
    database,
    chats,
    delivery,
    commands,
    agent,
    auth,
    whatsAppMessaging,
    webMessaging,
    storage,
    speechToText,
    isDevelopment,
    logger,
  );
  return {
    config,
    logger,
    services: {
      accounts,
      artifacts,
      auth,
      aiModels,
      cashFlow,
      delivery,
      kanban,
      monthlyExpenses,
      monthlyExpensePayments,
      mcp: new McpService(externalTools),
      mcpOAuth: new McpOAuthService(
        database,
        new McpOAuthRepository(database),
        auth,
        clock,
      ),
      messaging,
      migration: new MigrationService(migrations, config.auth),
      notes,
      status: new StatusService(
        new DatabaseStatusRepository(database),
        config.database,
        config.ai,
        config.deployment,
      ),
      todos,
      tools,
    },
  };
}
