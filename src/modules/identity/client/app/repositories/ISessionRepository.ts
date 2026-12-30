import type { CurrentUserDTO } from "~/modules/identity/contracts/http/identity";

export type ISessionRepository = {
  hasWebAccess(): Promise<boolean>;
  getCurrentUser(): Promise<CurrentUserDTO>;
  logout(): Promise<void>;
  cancelPendingRequests(): void;
};
