import { resolve } from "node:path";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { MessageRole } from "~/modules/chat/domain/message-role";
import { ReasoningEffort } from "~/modules/chat/domain/reasoning-effort";
import { PiAiChatGateway } from "~/modules/chat/server/gateways/pi.ai-chat";
import { loadConfig } from "~/server/shared/config/config";
import { loadModeEnv, resolveMode } from "../../plugins/env";

const root = resolve(import.meta.dirname, "..", "..");
const mode = resolveMode(process.env.MODE ?? "development");

loadModeEnv(mode, root);

const config = loadConfig(process.env);
const gateway = new PiAiChatGateway(config.ai);
const response = await gateway.complete({
  idUser: "pi-smoke-test",
  model: gateway.getDefaultModel(),
  channelAddress: "pi-smoke-test",
  messages: [
    {
      role: MessageRole.User,
      content: {
        type: MessageContentType.Text,
        text: "Reply with exactly: pi smoke ok",
      },
      timestamp: Date.now(),
    },
  ],
  tools: [],
  reasoningEffort: ReasoningEffort.Off,
});

console.log(
  JSON.stringify(
    {
      provider: config.ai.provider,
      model: config.ai.model,
      finishReason: response.finishReason,
      items: response.items,
      usage: response.usage,
    },
    undefined,
    2,
  ),
);
