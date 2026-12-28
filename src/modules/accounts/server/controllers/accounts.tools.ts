import { deleteUserByChatChannelAddress } from "~/modules/accounts/contracts/tools/delete-user-by-chat-channel-address";
import type { AccountsService } from "~/modules/accounts/server/services/accounts.service";
import type { ToolRouter } from "~/modules/chat/server/services/tool-router.service";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";

export function registerAccountTools(
  tools: ToolRouter,
  accounts: AccountsService,
) {
  tools.handleForUser(
    deleteUserByChatChannelAddress,
    async (_input, user, context) => {
      if (!context.channelAddress) {
        throw new UnauthorizedException("A chat channel address is required");
      }
      await accounts.deleteAccount(user.id, context.channelAddress);
      return { message: "The account was deleted successfully" };
    },
  );
}
