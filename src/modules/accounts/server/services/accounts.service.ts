import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import type { ChatDeliveryService } from "~/modules/chat/server/services/chat-delivery.service";
import type { User } from "~/modules/identity/domain/user";
import type { AuthService } from "~/modules/identity/server/services/auth.service";
import { assertValid } from "~/shared/domain/domain-errors";

export class AccountsService {
  constructor(
    private readonly auth: AuthService,
    private readonly chats: ChatRepository,
    private readonly delivery: ChatDeliveryService,
    private readonly clock: () => Date,
  ) {}

  async completeGoogleSignIn(state: string, code: string): Promise<void> {
    const { user, channelAddress, isNewUser } =
      await this.auth.handleGoogleRedirect(state, code);
    await this.linkChats(user);
    if (isNewUser) await this.delivery.sendSignedInMessage(channelAddress);
  }

  async completeWebGoogleSignIn(code: string): Promise<string> {
    const user = await this.auth.handleWebGoogleRedirect(code);
    await this.linkChats(user);
    return this.auth.createWebToken(user);
  }

  async deleteAccount(idUser: string, channelAddress: string): Promise<void> {
    await this.auth.deleteUserById(idUser);
    await this.deleteChat(channelAddress);
  }

  async deleteChat(channelAddress: string): Promise<void> {
    const chat = await this.chats.findByChannelAddress(channelAddress);
    assertValid(
      chat,
      "The user does not have an open chat",
      "Please create a chat first before continuing",
    );
    chat.deleteChat();
    await this.chats.save(chat);
  }

  private async linkChats(user: User): Promise<void> {
    await this.chats.syncUserAddresses(
      {
        idUser: user.id,
        email: user.email,
        phoneNumber: user.phoneNumber,
        bsuid: user.bsuid,
      },
      this.clock(),
    );
  }
}
