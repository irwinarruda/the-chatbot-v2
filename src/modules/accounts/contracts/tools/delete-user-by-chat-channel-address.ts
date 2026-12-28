import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";

export const deleteUserByChatChannelAddress = defineTool({
  name: "delete_user_by_chat_channel_address",
  description:
    "Delete the current user and all related data. Returns { message }.",
  inputSchema: z.object({}),
  mutating: true,
});
