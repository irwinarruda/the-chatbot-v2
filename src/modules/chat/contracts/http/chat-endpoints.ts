import { z } from "zod";
import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import { ChatMessagesResponseDTO, ChatOlderCursorDTO } from "./chat";

export const chatEndpoints = {
  getMessages: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/messages",
    query: z.object({ before: ChatOlderCursorDTO.optional() }),
    result: ChatMessagesResponseDTO,
  }),
};
