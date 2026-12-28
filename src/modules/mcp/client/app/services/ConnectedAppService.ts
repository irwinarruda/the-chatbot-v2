import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
import type { ConnectedAppDTO } from "~/modules/mcp/contracts/http/connected-app";

export const ConnectedAppErrorCode = {
  Loading: "loading",
  Revoking: "revoking",
} as const;
export type ConnectedAppErrorCode = ValueOf<typeof ConnectedAppErrorCode>;

export interface ConnectedAppService {
  connectedApps?: ConnectedAppDTO[];
  isConnectedAppRevoking: boolean;
  connectedAppError?: ConnectedAppErrorCode | ApiError;
  loadConnectedApps: () => Promise<void>;
  revokeConnectedApp: (clientId: string) => Promise<void>;
  resetConnectedApps: () => void;
}

const initialConnectedAppState = {
  connectedApps: undefined,
  isConnectedAppRevoking: false,
  connectedAppError: undefined,
};

export const createConnectedAppService: ServiceCreator<ConnectedAppService> = (
  set,
  get,
) => {
  let listRequest = 0;
  let session = 0;
  return {
    ...initialConnectedAppState,
    async loadConnectedApps() {
      const request = ++listRequest;
      set({ connectedAppError: undefined });
      try {
        const connectedApps = await container
          .get("IConnectedAppRepository")
          .listConnectedApps();
        if (request === listRequest) set({ connectedApps });
      } catch (error) {
        if (request !== listRequest) return;
        set({
          connectedAppError: clientError(error, ConnectedAppErrorCode.Loading),
        });
      }
    },
    async revokeConnectedApp(clientId) {
      const { isConnectedAppRevoking } = get();
      if (isConnectedAppRevoking) return;
      const revokingSession = session;
      set({ isConnectedAppRevoking: true, connectedAppError: undefined });
      try {
        await container
          .get("IConnectedAppRepository")
          .revokeConnectedApp(clientId);
        if (revokingSession !== session) return;
        listRequest += 1;
        set((state) => ({
          connectedApps: state.connectedApps?.filter(
            (app) => app.clientId !== clientId,
          ),
        }));
      } catch (error) {
        if (revokingSession !== session) return;
        set({
          connectedAppError: clientError(error, ConnectedAppErrorCode.Revoking),
        });
      } finally {
        if (revokingSession === session) set({ isConnectedAppRevoking: false });
      }
    },
    resetConnectedApps() {
      listRequest += 1;
      session += 1;
      set(initialConnectedAppState);
    },
  };
};
