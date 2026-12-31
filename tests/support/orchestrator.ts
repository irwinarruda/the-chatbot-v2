import { faker } from "@faker-js/faker";
import { v4 as uuidv4 } from "uuid";
import type { AccountsService } from "~/modules/accounts/server/services/accounts.service";
import type { ArtifactService } from "~/modules/artifacts/server/services/artifact.service";
import { MemoryCashFlowSpreadsheetGateway } from "~/modules/cash-flow/server/gateways/memory.cash-flow-spreadsheet";
import type { CashFlowService } from "~/modules/cash-flow/server/services/cash-flow.service";
import type { MonthlyExpenseService } from "~/modules/cash-flow/server/services/monthly-expense.service";
import { ChatChannel } from "~/modules/chat/domain/chat-channel";
import type { MessageLocale } from "~/modules/chat/domain/message-locale";
import { FixedSpeechToTextGateway } from "~/modules/chat/server/gateways/fixed.speech-to-text";
import { FixedStorageGateway } from "~/modules/chat/server/gateways/fixed.storage";
import { LocalWebMessagingGateway } from "~/modules/chat/server/gateways/local.web-messaging";
import { ScriptedAiChatGateway } from "~/modules/chat/server/gateways/scripted.ai-chat";
import { ScriptedWhatsAppMessagingGateway } from "~/modules/chat/server/gateways/scripted.whatsapp-messaging";
import { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import type { ChatResponseProgressListener } from "~/modules/chat/server/services/ai-agent.service";
import type { ChatDeliveryService } from "~/modules/chat/server/services/chat-delivery.service";
import type { MessagingService } from "~/modules/chat/server/services/messaging.service";
import type { ToolExecutor } from "~/modules/chat/server/services/tool-executor.service";
import { hasLetter } from "~/modules/identity/domain/bsuid";
import { addDigitNine } from "~/modules/identity/domain/phone-number";
import { User } from "~/modules/identity/domain/user";
import { ScriptedAuthGateway } from "~/modules/identity/server/gateways/scripted.auth";
import { UserRepository } from "~/modules/identity/server/repositories/user.repository";
import type { AuthService } from "~/modules/identity/server/services/auth.service";
import { GoogleCredentialEncryptionService } from "~/modules/identity/server/utils/google-credential-encryption";
import type { KanbanService } from "~/modules/kanban/server/services/kanban.service";
import type { McpService } from "~/modules/mcp/server/services/mcp.service";
import type { McpOAuthService } from "~/modules/mcp/server/services/mcp-oauth.service";
import type { NoteService } from "~/modules/notes/server/services/note.service";
import { NodePgMigrationsGateway } from "~/modules/system/server/gateways/node-pg.migrations";
import type { MigrationService } from "~/modules/system/server/services/migration.service";
import type { StatusService } from "~/modules/system/server/services/status.service";
import type { TodoService } from "~/modules/todos/server/services/todo.service";
import { createServer, type Server } from "~/server/server";
import type {
  AiConfig,
  AuthConfig,
  Config,
  DatabaseConfig,
  GoogleConfig,
  GoogleSheetsConfig,
  JwtConfig,
  OpenAiConfig,
} from "~/server/shared/config/config";
import { loadConfig } from "~/server/shared/config/config";
import { Database } from "~/server/shared/database/postgres.database";
import { MemoryLoggerGateway } from "~/server/shared/gateways/memory.logger";
import { ValidationException } from "~/shared/domain/domain-errors";

export type TranscriptDTO = {
  id: string;
  transcript: string;
  mediaUrl?: string;
  mimeType?: string;
  createdAt: Date;
};

export class Orquestrator {
  config: Config;
  database: Database;
  chatRepository: ChatRepository;
  server: Server;

  databaseConfig: DatabaseConfig;
  googleConfig: GoogleConfig;
  googleSheetsConfig: GoogleSheetsConfig;
  aiConfig: AiConfig;
  authConfig: AuthConfig;
  openAiConfig: OpenAiConfig;
  jwtConfig: JwtConfig;

  userRepository: UserRepository;
  authService: AuthService;
  accountsService: AccountsService;
  deliveryService: ChatDeliveryService;
  artifactService: ArtifactService;
  messagingService: MessagingService;
  statusService: StatusService;
  cashFlowService: CashFlowService;
  monthlyExpenseService: MonthlyExpenseService;
  kanbanService: KanbanService;
  todoService: TodoService;
  noteService: NoteService;
  migrationService: MigrationService;
  mcpService: McpService;
  mcpOAuthService: McpOAuthService;
  aiToolService: ToolExecutor;
  aiGateway: ScriptedAiChatGateway;
  cashFlowSpreadsheetGateway: MemoryCashFlowSpreadsheetGateway;
  googleAuthGateway: ScriptedAuthGateway;
  whatsAppMessagingGateway: ScriptedWhatsAppMessagingGateway;
  loggerGateway: MemoryLoggerGateway;

  constructor() {
    this.config = loadConfig(process.env);
    this.config.database = workerDatabase(this.config.database);
    this.database = new Database(this.config.database.connectionString, {
      onnotice: () => {},
    });
    this.chatRepository = new ChatRepository(this.database);

    this.databaseConfig = this.config.database;
    this.googleConfig = this.config.google;
    this.googleSheetsConfig = this.config.googleSheets;
    this.aiConfig = this.config.ai;
    this.authConfig = this.config.auth;
    this.openAiConfig = this.config.openAi;
    this.jwtConfig = this.config.jwt;
    this.aiGateway = new ScriptedAiChatGateway();
    this.cashFlowSpreadsheetGateway = new MemoryCashFlowSpreadsheetGateway(
      this.googleSheetsConfig,
    );
    this.googleAuthGateway = new ScriptedAuthGateway(this.googleConfig);
    this.whatsAppMessagingGateway = new ScriptedWhatsAppMessagingGateway();
    this.loggerGateway = new MemoryLoggerGateway();
    this.server = createServer(
      this.config,
      {
        database: this.database,
        aiChat: this.aiGateway,
        cashFlowSpreadsheet: this.cashFlowSpreadsheetGateway,
        googleAuth: this.googleAuthGateway,
        logger: this.loggerGateway,
        migrations: new NodePgMigrationsGateway(
          this.database,
          this.databaseConfig,
        ),
        speechToText: new FixedSpeechToTextGateway(),
        storage: new FixedStorageGateway(),
        webMessaging: new LocalWebMessagingGateway(),
        whatsAppMessaging: this.whatsAppMessagingGateway,
      },
      { isDevelopment: import.meta.env.DEV, clock: () => new Date() },
    );
    this.userRepository = new UserRepository(
      this.database,
      new GoogleCredentialEncryptionService(
        this.config.credentialEncryption.key,
      ),
    );
    this.authService = this.server.services.auth;
    this.accountsService = this.server.services.accounts;
    this.deliveryService = this.server.services.delivery;
    this.artifactService = this.server.services.artifacts;
    this.messagingService = this.server.services.messaging;
    this.statusService = this.server.services.status;
    this.cashFlowService = this.server.services.cashFlow;
    this.monthlyExpenseService = this.server.services.monthlyExpenses;
    this.kanbanService = this.server.services.kanban;
    this.todoService = this.server.services.todos;
    this.noteService = this.server.services.notes;
    this.migrationService = this.server.services.migration;
    this.aiToolService = this.server.services.tools;
    this.mcpService = this.server.services.mcp;
    this.mcpOAuthService = this.server.services.mcpOAuth;
  }

  async createDatabase(): Promise<void> {
    const configured = loadConfig(process.env).database;
    if (this.databaseConfig.name === configured.name) return;
    const database = new Database(configured.connectionString);
    const existing = await database.sql`
      SELECT 1 FROM pg_database WHERE datname = ${this.databaseConfig.name}
    `;
    if (existing.length === 0) {
      await database.sql`
        CREATE DATABASE ${database.sql(this.databaseConfig.name)}
      `;
    }
    await database.close();
  }

  async wipeDatabase(): Promise<void> {
    await this.database.sql`DROP SCHEMA IF EXISTS public CASCADE`;
    await this.database.sql`CREATE SCHEMA public`;
  }

  async rebuildDatabase(): Promise<void> {
    await this.wipeDatabase();
    await this.migrationService.runPendingMigrations(
      this.authConfig.hashPassword,
    );
  }

  async clearDatabase(): Promise<void> {
    if ((await this.migrationService.listPendingMigrations()).length > 0) {
      await this.rebuildDatabase();
      return;
    }
    await this.truncateTables();
  }

  private async truncateTables(): Promise<void> {
    const tables = await this.database.sql<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND tablename <> 'pgmigrations'
    `;
    if (tables.length === 0) return;
    await this.database.sql`
      TRUNCATE ${this.database.sql(tables.map((table) => table.tablename))}
      RESTART IDENTITY CASCADE
    `;
  }

  async createUser(options?: {
    name?: string;
    phoneNumber?: string;
    email?: string;
    bsuid?: string;
  }): Promise<User> {
    const name = options?.name ?? faker.person.fullName().slice(0, 29);
    const user = new User(
      name,
      options?.phoneNumber ??
        faker.phone
          .number({ style: "national" })
          .replace(/\D/g, "")
          .padStart(13, "55"),
      options?.email ?? faker.internet.email().toLowerCase(),
    );
    if (options?.bsuid) {
      user.bsuid = options.bsuid;
    }
    await this.userRepository.create(user);
    return user;
  }

  receiveWebMessage(
    webAddress: string,
    body: Record<string, unknown>,
    onProgress?: ChatResponseProgressListener,
    locale?: MessageLocale,
  ) {
    return this.messagingService.receiveWebMessage(
      webAddress,
      { ...body, clientMessageId: body.clientMessageId ?? uuidv4() },
      onProgress,
      locale,
    );
  }

  async getChatByPhoneNumber(phoneNumber: string) {
    return this.chatRepository.findByChannelAddress(
      addDigitNine(phoneNumber),
      ChatChannel.WhatsApp,
    );
  }

  async listUsers(): Promise<User[]> {
    const rows = await this.database.sql<{ id: string }[]>`
      SELECT id FROM users
    `;
    const users = await Promise.all(
      rows.map(({ id }) => this.userRepository.findById(id)),
    );
    return users.filter((user) => user !== undefined);
  }

  async deleteUser(channelAddress: string): Promise<void> {
    const user = await this.userRepository.findByChannelAddress(channelAddress);
    if (!user) throw new Error("The user to delete must exist");
    await this.accountsService.deleteAccount(user.id, channelAddress);
  }

  async addAllowedNumber(phoneNumber: string): Promise<void> {
    await this.addAllowedWhatsAppId(addDigitNine(phoneNumber));
  }

  async addAllowedWhatsAppId(whatsAppAddress: string): Promise<void> {
    await this.insertAllowedChannelAddress({
      channel: ChatChannel.WhatsApp,
      channelAddress: this.normalizeWhatsAppChannelAddress(whatsAppAddress),
    });
  }

  async addAllowedWebId(webAddress: string): Promise<void> {
    await this.insertAllowedChannelAddress({
      channel: ChatChannel.Web,
      channelAddress: webAddress.trim().toLowerCase(),
    });
  }

  private async insertAllowedChannelAddress(dto: {
    channel: ChatChannel;
    channelAddress: string;
  }): Promise<void> {
    if (!dto.channelAddress) {
      throw new ValidationException("Allowed entry requires a channel address");
    }
    await this.database.sql`
      INSERT INTO allowed_entries (id, channel, channel_address, created_at)
      VALUES (
        ${uuidv4()},
        ${dto.channel},
        ${dto.channelAddress},
        ${new Date()}
      )
      ON CONFLICT DO NOTHING
    `;
  }

  async getTranscripts(channelAddress: string): Promise<TranscriptDTO[]> {
    const normalizedId = this.normalizeWhatsAppChannelAddress(channelAddress);
    const dbMessages = await this.database.sql<TestDbMessage[]>`
      SELECT
        m.id,
        m.content->>'transcript' AS transcript,
        m.content->>'mediaUrl' AS media_url,
        m.content->>'mimeType' AS mime_type,
        m.created_at
      FROM messages m
      INNER JOIN chats c ON c.id = m.id_chat
      WHERE (
        c.whatsapp_address = ${channelAddress}
        OR c.whatsapp_address = ${normalizedId}
        OR c.web_address = ${channelAddress}
      )
      AND c.is_deleted = false
      AND m.content->>'type' = 'audio'
      AND m.content->>'transcript' IS NOT NULL
      ORDER BY m.created_at DESC
    `;
    return dbMessages.map((m) => ({
      id: m.id,
      transcript: m.transcript ?? "",
      mediaUrl: m.media_url ?? undefined,
      mimeType: m.mime_type ?? undefined,
      createdAt: m.created_at,
    }));
  }

  private normalizeWhatsAppChannelAddress(channelAddress: string): string {
    const trimmedChannelAddress = channelAddress.trim();
    if (hasLetter(trimmedChannelAddress)) {
      return trimmedChannelAddress;
    }
    return addDigitNine(trimmedChannelAddress);
  }

  async close(): Promise<void> {
    await this.database.close();
  }
}

type TestDbMessage = {
  id: string;
  transcript?: string;
  media_url?: string;
  mime_type?: string;
  created_at: Date;
};

// Test files run in parallel, so each worker wipes a database of its own. The
// first one uses the configured database.
function workerDatabase(configured: DatabaseConfig): DatabaseConfig {
  const worker = process.env.VITEST_POOL_ID ?? "1";
  if (worker === "1") return configured;
  const name = `${configured.name}_${worker}`;
  const url = new URL(configured.connectionString);
  url.pathname = `/${name}`;
  return { connectionString: url.toString(), name };
}

export let orquestrator: Orquestrator;

beforeAll(async () => {
  orquestrator = new Orquestrator();
  await orquestrator.createDatabase();
  await orquestrator.rebuildDatabase();
});

afterAll(async () => {
  await orquestrator.close();
});
