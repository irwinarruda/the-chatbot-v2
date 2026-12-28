import { z } from "zod";
import { ToolTopic } from "~/modules/chat/domain/tool-exposure";

export const ChatbotGuideToolDTO = z.object({
  topic: z
    .enum(ToolTopic)
    .describe(`Area to learn: ${Object.values(ToolTopic).join(", ")}`),
});

export type ChatbotGuideToolDTO = z.infer<typeof ChatbotGuideToolDTO>;
