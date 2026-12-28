import { registerBunOAuthFlows } from "@earendil-works/pi-ai/bun-oauth";
import { waitUntil } from "@vercel/functions";
import { GoogleCashFlowSpreadsheetGateway } from "~/modules/cash-flow/server/gateways/google.cash-flow-spreadsheet";
import { LocalWebMessagingGateway } from "~/modules/chat/server/gateways/local.web-messaging";
import { MetaWhatsAppMessagingGateway } from "~/modules/chat/server/gateways/meta.whatsapp-messaging";
import { OpenAiSpeechToTextGateway } from "~/modules/chat/server/gateways/openai.speech-to-text";
import { PiAiChatGateway } from "~/modules/chat/server/gateways/pi.ai-chat";
import { R2StorageGateway } from "~/modules/chat/server/gateways/r2.storage";
import { AiCredentialRepository } from "~/modules/chat/server/repositories/ai-credential.repository";
import { AiCredentialEncryption } from "~/modules/chat/server/utils/ai-credential-encryption";
import { GoogleAuthGateway } from "~/modules/identity/server/gateways/google.auth";
import { NodePgMigrationsGateway } from "~/modules/system/server/gateways/node-pg.migrations";
import { createServer, type Server } from "~/server/server";
import { loadConfig } from "~/server/shared/config/config";
import { Database } from "~/server/shared/database/postgres.database";
import { ConsoleLoggerGateway } from "~/server/shared/gateways/console.logger";
import { OtelLoggerGateway } from "~/server/shared/gateways/otel.logger";

registerBunOAuthFlows();

let server: Server | undefined;

export function getServer(): Server {
  server ??= createProductionServer();
  return server;
}

function createProductionServer(): Server {
  const config = loadConfig(process.env);
  const database = new Database(config.database.connectionString);
  return createServer(
    config,
    {
      database,
      aiChat: new PiAiChatGateway(
        config.ai,
        new AiCredentialRepository(
          database,
          new AiCredentialEncryption(config.credentialEncryption.key),
        ),
      ),
      cashFlowSpreadsheet: new GoogleCashFlowSpreadsheetGateway(
        config.google,
        config.googleSheets,
      ),
      googleAuth: new GoogleAuthGateway(config.google),
      logger: config.telemetry.logsEndpoint
        ? new OtelLoggerGateway(config.telemetry, config.deployment, waitUntil)
        : new ConsoleLoggerGateway(),
      migrations: new NodePgMigrationsGateway(database, config.database),
      speechToText: new OpenAiSpeechToTextGateway(config.openAi),
      storage: new R2StorageGateway(config.r2),
      webMessaging: new LocalWebMessagingGateway(),
      whatsAppMessaging: new MetaWhatsAppMessagingGateway(config.whatsApp),
    },
    { isDevelopment: import.meta.env.DEV, clock: () => new Date() },
  );
}
