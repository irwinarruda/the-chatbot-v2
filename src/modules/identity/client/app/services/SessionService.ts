import { container } from "~/client/shared/container";
import { ApiError, clientError } from "~/client/shared/error/ApiError";
import type { AppServices, ServiceCreator } from "~/client/shared/stores/app";
import type { CurrentUserDTO } from "~/modules/identity/contracts/http/identity";

export interface SessionService {
  currentUser?: CurrentUserDTO;
  sessionError?: ApiError | "logout";
  isLoggingOut: boolean;
  isSessionExpired: boolean;
  hasWebAccess: () => Promise<boolean>;
  confirmWebAccess: () => void;
  bootstrapSession: () => Promise<"ok" | "unauthorized" | "not_registered">;
  expireSession: () => void;
  logout: () => Promise<void>;
}

export const createSessionService: ServiceCreator<SessionService> = (
  set,
  get,
) => {
  let generation = 0;
  let isAccessConfirmed = false;
  function endSession(change: Partial<SessionService>) {
    isAccessConfirmed = false;
    generation += 1;
    container.get("ISessionRepository").cancelPendingRequests();
    resetFeatures(get());
    set({ currentUser: undefined, sessionError: undefined, ...change });
  }
  return {
    currentUser: undefined,
    sessionError: undefined,
    isLoggingOut: false,
    isSessionExpired: false,
    async hasWebAccess() {
      if (isAccessConfirmed) return true;
      return container.get("ISessionRepository").hasWebAccess();
    },
    confirmWebAccess() {
      isAccessConfirmed = true;
    },
    async bootstrapSession() {
      const { isLoggingOut } = get();
      if (isLoggingOut) return "unauthorized";
      const request = ++generation;
      try {
        const user = await container.get("ISessionRepository").getCurrentUser();
        if (request !== generation) return "unauthorized";
        const { currentUser } = get();
        if (currentUser && currentUser.id !== user.id) resetFeatures(get());
        set({ currentUser: user, isSessionExpired: false });
        return "ok";
      } catch (error) {
        if (request !== generation) return "unauthorized";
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
      endSession({ isSessionExpired: true });
    },
    async logout() {
      const { isLoggingOut } = get();
      if (isLoggingOut) return;
      endSession({ isLoggingOut: true });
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

function resetFeatures(app: AppServices) {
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
