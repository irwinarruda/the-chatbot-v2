import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
import type { CurrentUserDTO } from "~/modules/identity/contracts/http/identity";

export type SessionService = {
  currentUser?: CurrentUserDTO;
  sessionError?: ApiError | "logout";
  isLoggingOut: boolean;
  isSessionExpired: boolean;
  hasWebAccess(): Promise<boolean>;
  confirmWebAccess(): void;
  bootstrapSession(): Promise<"ok" | "unauthorized" | "not_registered">;
  expireSession(): void;
  logout(): Promise<void>;
};

type SessionAccess = {
  generation: number;
  isConfirmed: boolean;
};

export const createSessionService: ServiceCreator<SessionService> = (
  set,
  get,
) => {
  const access: SessionAccess = { generation: 0, isConfirmed: false };

  return {
    currentUser: undefined,
    sessionError: undefined,
    isLoggingOut: false,
    isSessionExpired: false,
    async hasWebAccess() {
      if (access.isConfirmed) return true;
      return container.get("ISessionRepository").hasWebAccess();
    },
    confirmWebAccess() {
      access.isConfirmed = true;
    },
    async bootstrapSession() {
      const { isLoggingOut } = get();
      if (isLoggingOut) return "unauthorized";
      const request = ++access.generation;
      try {
        const user = await container.get("ISessionRepository").getCurrentUser();
        if (request !== access.generation) return "unauthorized";
        const { currentUser } = get();
        if (currentUser && currentUser.id !== user.id) _resetFeatures(get());
        set({ currentUser: user, isSessionExpired: false });
        return "ok";
      } catch (error) {
        if (request !== access.generation) return "unauthorized";
        if (!(error instanceof ApiError)) throw error;
        const { statusCode } = error;
        if (statusCode !== 401 && statusCode !== 404) throw error;
        const { expireSession } = get();
        expireSession();
        if (statusCode === 401) return "unauthorized";
        set({ isSessionExpired: false });
        return "not_registered";
      }
    },
    expireSession() {
      _endSession(set, get, access, { isSessionExpired: true });
    },
    async logout() {
      const { isLoggingOut } = get();
      if (isLoggingOut) return;
      _endSession(set, get, access, { isLoggingOut: true });
      try {
        await container.get("ISessionRepository").logout();
        set({ isSessionExpired: true });
      } catch (error) {
        set({ sessionError: clientError(error, "logout") });
        throw error;
      } finally {
        set({ isLoggingOut: false });
      }
    },
  };
};

function _endSession(
  set: SetOwn<SessionService>,
  get: () => AppServices,
  access: SessionAccess,
  change: Partial<SessionService>,
) {
  access.isConfirmed = false;
  access.generation += 1;
  container.get("ISessionRepository").cancelPendingRequests();
  _resetFeatures(get());
  set({ currentUser: undefined, sessionError: undefined, ...change });
}

function _resetFeatures(app: AppServices) {
  app.resetRecording();
  app.resetChat();
  app.resetNotes();
  app.resetKanban();
  app.resetTodos();
  app.resetCashFlow();
  app.resetMonthlyExpenses();
  app.resetArtifacts();
  app.resetConnectedApps();
}
