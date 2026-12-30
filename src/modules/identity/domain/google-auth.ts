export const GoogleRedirectTarget = {
  App: "app",
  Web: "web",
} as const;
export type GoogleRedirectTarget = ValueOf<typeof GoogleRedirectTarget>;

export const AppLoginChallengePattern = /^[A-Za-z0-9_-]{22}$/;

export type GoogleTokensDTO = {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number | undefined;
};

export type GoogleUserInfoDTO = {
  name: string;
  email: string;
};

export type SyncUserChatAddressesDTO = {
  idUser: string;
  email?: string;
  phoneNumber?: string;
  bsuid?: string;
};

export type GoogleLoginResultDTO =
  { type: "redirect"; url: string } | { type: "alreadySignedIn" };

export type WebGoogleLoginResultDTO = {
  type: "redirect";
  url: string;
};
