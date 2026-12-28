import type { WebAuthTokenPayloadDTO } from "~/modules/identity/contracts/http/identity";
import { BsuidUtils } from "~/modules/identity/domain/bsuid";
import {
  AppLoginChallengePattern,
  type GoogleLoginResultDTO,
  GoogleRedirectTarget,
  type GoogleTokensDTO,
  type GoogleUserInfoDTO,
  type WebGoogleLoginResultDTO,
} from "~/modules/identity/domain/google-auth";
import { PhoneNumberUtils } from "~/modules/identity/domain/phone-number";
import { shortenUserName, User } from "~/modules/identity/domain/user";
import type { AuthGateway } from "~/modules/identity/server/gateways/auth";
import type {
  GoogleAuthChallenge,
  GoogleAuthChallengeRepository,
} from "~/modules/identity/server/repositories/google-auth-challenge.repository";
import type { UserRepository } from "~/modules/identity/server/repositories/user.repository";
import type { Jwt } from "~/modules/identity/server/utils/jwt";
import type {
  DatabaseGateway,
  DatabaseGatewaySql,
} from "~/server/shared/database/database";
import {
  NotFoundException,
  UnauthorizedException,
} from "~/server/shared/errors/application-errors";
import { assertValid } from "~/shared/domain/domain-errors";

const APP_LOGIN_CHALLENGE_TTL_MS = 10 * 60 * 1000;

interface GoogleSignInDTO {
  user: User;
  channelAddress: string;
  isNewUser: boolean;
}

export class AuthService {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly users: UserRepository,
    private readonly challenges: GoogleAuthChallengeRepository,
    private readonly jwt: Jwt,
    private readonly googleAuth: AuthGateway,
    private readonly clock: () => Date,
  ) {}

  async getAppLoginUrl(channelAddress: string): Promise<string> {
    assertValid(channelAddress, "Login provider ID is required");
    const challenge = await this.challenges.issue(
      channelAddress,
      APP_LOGIN_CHALLENGE_TTL_MS,
      this.clock(),
    );
    return this.googleAuth.getAppLoginUrl(challenge);
  }

  async handleGoogleLogin(challenge: string): Promise<GoogleLoginResultDTO> {
    const appChallenge = await this.getActiveAppLoginChallenge(challenge);
    const user = await this.getUserByChatChannelAddress(
      appChallenge.channelAddress,
    );
    if (user?.googleCredential) {
      const isConsumed = await this.challenges.consumeActive(
        challenge,
        this.clock(),
      );
      if (!isConsumed) throw createInvalidAppLoginChallengeError();
      return { type: "alreadySignedIn" };
    }
    const url = this.googleAuth.createAuthorizationCodeUrl(
      challenge,
      GoogleRedirectTarget.App,
    );
    return { type: "redirect", url };
  }

  async handleGoogleRedirect(
    state: string,
    code: string,
  ): Promise<GoogleSignInDTO> {
    await this.getActiveAppLoginChallenge(state);
    const tokens = await this.googleAuth.exchangeCodeForTokens(
      code,
      GoogleRedirectTarget.App,
    );
    const userinfo = await this.googleAuth.getUserInfo(tokens.accessToken);
    return this.database.transaction(async (sql) => {
      const appChallenge = await this.getActiveAppLoginChallenge(
        state,
        sql,
        true,
      );
      const signIn = await this.saveUserFromGoogleAuth(
        appChallenge.channelAddress,
        tokens,
        userinfo,
        sql,
      );
      await this.challenges.consume(appChallenge.id, this.clock(), sql);
      return signIn;
    });
  }

  async handleWebGoogleLogin(state: string): Promise<WebGoogleLoginResultDTO> {
    const url = this.googleAuth.createAuthorizationCodeUrl(
      state,
      GoogleRedirectTarget.Web,
    );
    return { type: "redirect", url };
  }

  async handleWebGoogleRedirect(code: string): Promise<User> {
    const tokens = await this.googleAuth.exchangeCodeForTokens(
      code,
      GoogleRedirectTarget.Web,
    );
    const userinfo = await this.googleAuth.getUserInfo(tokens.accessToken);
    const user = await this.getUserByEmail(userinfo.email);
    if (!user) {
      throw new NotFoundException(
        "User not found",
        "Register this Google account in the app before signing in on the web.",
      );
    }
    await this.saveTokens(user, tokens);
    return user;
  }

  async refreshGoogleCredential(user: User): Promise<void> {
    assertValid(
      user.googleCredential,
      "Something went wrong refreshing user credentials.",
    );
    const tokens = await this.googleAuth.refreshToken(
      user.googleCredential.accessToken,
      user.googleCredential.refreshToken,
    );
    await this.saveTokens(user, tokens);
  }

  async verifyWebToken(token: string): Promise<WebAuthTokenPayloadDTO> {
    if (!token) {
      throw new UnauthorizedException(
        "Authentication required",
        "Please log in to continue.",
      );
    }
    let payload: WebAuthTokenPayloadDTO;
    try {
      payload = await this.jwt.verify<WebAuthTokenPayloadDTO>(token);
    } catch {
      throw new UnauthorizedException(
        "Invalid or expired authentication token",
        "Please log in again.",
      );
    }
    if (!payload.userId || !payload.email || payload.purpose !== "web-auth") {
      throw new UnauthorizedException(
        "Invalid authentication token",
        "Please log in again.",
      );
    }
    return payload;
  }

  async authenticateWebUser(token: string): Promise<User> {
    const payload = await this.verifyWebToken(token);
    const user = await this.getUserById(payload.userId);
    if (!user || user.email !== payload.email || user.isInactive) {
      throw new UnauthorizedException(
        "Invalid authentication token",
        "Please log in again.",
      );
    }
    return user;
  }

  async createWebToken(user: User): Promise<string> {
    return this.jwt.sign({
      userId: user.id,
      email: user.email,
      phoneNumber: user.phoneNumber,
      purpose: "web-auth",
    });
  }

  async getUserByChatChannelAddress(id: string): Promise<User | undefined> {
    return this.users.findByChannelAddress(id);
  }

  async getUserByPhoneNumber(phoneNumber: string): Promise<User | undefined> {
    return this.users.findByPhoneNumber(phoneNumber);
  }

  async getUserById(id: string): Promise<User | undefined> {
    return this.users.findById(id);
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return this.users.findByEmail(email);
  }

  async deleteUserById(idUser: string): Promise<void> {
    await this.users.deleteById(idUser);
  }

  private async saveUserFromGoogleAuth(
    channelAddress: string,
    tokens: GoogleTokensDTO,
    userinfo: GoogleUserInfoDTO,
    sql: DatabaseGatewaySql,
  ): Promise<GoogleSignInDTO> {
    const email = userinfo.email.toLowerCase();
    const userByEmail = await this.users.findByEmail(email, sql);
    const aliasUser = await this.users.findByChannelAddress(
      channelAddress,
      sql,
    );
    const user = userByEmail ?? aliasUser;
    const isAliasOfAnother = aliasUser && user?.id !== aliasUser.id;
    const isAnotherEmail = user?.email && user.email !== email;
    if (isAliasOfAnother || isAnotherEmail) {
      throw new UnauthorizedException(
        "The logged in Google account does not match this WhatsApp identity.",
        "Log in with the correct Google account and try again.",
      );
    }
    const isBsuid = BsuidUtils.containsLetter(channelAddress);
    const phoneNumber = isBsuid
      ? undefined
      : PhoneNumberUtils.addDigitNine(channelAddress);
    if (!user) {
      const newUser = new User(
        shortenUserName(userinfo.name),
        phoneNumber,
        email,
      );
      if (isBsuid) newUser.bsuid = channelAddress;
      newUser.createGoogleCredential(
        tokens.accessToken,
        tokens.refreshToken,
        tokens.expiresInSeconds,
      );
      await this.users.create(newUser, sql);
      return { user: newUser, channelAddress, isNewUser: true };
    }
    if (isBsuid) user.bsuid = channelAddress;
    user.phoneNumber ??= phoneNumber;
    await this.saveTokens(user, tokens, sql);
    if (!user.email) user.updateEmail(email);
    await this.users.save(user, sql);
    return { user, channelAddress, isNewUser: false };
  }

  private async saveTokens(
    user: User,
    { accessToken, refreshToken, expiresInSeconds }: GoogleTokensDTO,
    sql?: DatabaseGatewaySql,
  ): Promise<void> {
    if (user.googleCredential) {
      user.updateGoogleCredential(accessToken, refreshToken, expiresInSeconds);
      await this.users.saveCredential(user.googleCredential, sql);
      return;
    }
    const googleCredential = user.createGoogleCredential(
      accessToken,
      refreshToken,
      expiresInSeconds,
    );
    await this.users.createCredential(googleCredential, sql);
  }

  private async getActiveAppLoginChallenge(
    challenge: string,
    sql?: DatabaseGatewaySql,
    isLocked = false,
  ): Promise<GoogleAuthChallenge> {
    if (!AppLoginChallengePattern.test(challenge))
      throw createInvalidAppLoginChallengeError();
    const appChallenge = await this.challenges.findActive(
      challenge,
      sql,
      isLocked,
    );
    if (!appChallenge) throw createInvalidAppLoginChallengeError();
    return appChallenge;
  }
}

function createInvalidAppLoginChallengeError(): UnauthorizedException {
  return new UnauthorizedException(
    "Invalid or expired login link",
    "Request a new login link in WhatsApp and try again.",
  );
}
