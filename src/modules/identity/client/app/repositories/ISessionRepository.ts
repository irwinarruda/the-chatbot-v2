import type { CurrentUserDTO } from "~/modules/identity/contracts/http/identity";

export interface ISessionRepository {
  hasWebAccess(): Promise<boolean>;
  getCurrentUser(): Promise<CurrentUserDTO>;
  logout(): Promise<void>;
  cancelPendingRequests(): void;
}
