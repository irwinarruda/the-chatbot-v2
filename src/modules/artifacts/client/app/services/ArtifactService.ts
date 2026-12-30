import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type {
  AppServices,
  ServiceCreator,
  SetOwn,
} from "~/client/shared/stores/app";
import type {
  ArtifactDTO,
  ArtifactUploadTokenStatusResponseDTO,
  ArtifactViewerDTO,
} from "~/modules/artifacts/contracts/http/artifact";
import { ArtifactVisibility } from "~/modules/artifacts/domain/artifact-visibility";

export const ArtifactErrorCode = {
  Loading: "loading",
  Saving: "saving",
  Deleting: "deleting",
} as const;
export type ArtifactErrorCode = ValueOf<typeof ArtifactErrorCode>;

export const UploadTokenErrorCode = {
  Loading: "loading",
  Mutation: "mutation",
} as const;
export type UploadTokenErrorCode = ValueOf<typeof UploadTokenErrorCode>;

export type ArtifactService = {
  artifacts: ArtifactDTO[];
  isArtifactsLoading: boolean;
  isArtifactSubmitting: boolean;
  artifactError?: ArtifactErrorCode | ApiError;
  uploadTokenStatus?: ArtifactUploadTokenStatusResponseDTO;
  revealedUploadToken?: string;
  isUploadTokenSubmitting: boolean;
  uploadTokenError?: UploadTokenErrorCode | ApiError;
  viewedArtifact?: ArtifactViewerDTO;
  hasViewedArtifactError: boolean;
  loadArtifacts(): Promise<void>;
  toggleArtifactVisibility(artifact: ArtifactDTO): Promise<void>;
  deleteArtifact(artifactId: string): Promise<void>;
  loadUploadTokenStatus(): Promise<void>;
  hideUploadToken(): void;
  rotateUploadToken(): Promise<void>;
  revokeUploadToken(): Promise<void>;
  viewArtifact(artifactId: string): Promise<void>;
  closeArtifact(): void;
  resetArtifacts(): void;
};

const initialArtifactState = {
  artifacts: [],
  isArtifactsLoading: true,
  isArtifactSubmitting: false,
  artifactError: undefined,
  uploadTokenStatus: undefined,
  revealedUploadToken: undefined,
  isUploadTokenSubmitting: false,
  uploadTokenError: undefined,
  viewedArtifact: undefined,
  hasViewedArtifactError: false,
};

type ArtifactRequests = {
  list: number;
  token: number;
  view: number;
};

export const createArtifactService: ServiceCreator<ArtifactService> = (
  set,
  get,
) => {
  const requests: ArtifactRequests = { list: 0, token: 0, view: 0 };

  return {
    ...initialArtifactState,
    async loadArtifacts() {
      const request = ++requests.list;
      try {
        set({ isArtifactsLoading: true, artifactError: undefined });
        const artifacts = await container
          .get("IArtifactRepository")
          .listArtifacts();
        if (request === requests.list) set({ artifacts });
      } catch (error) {
        if (request === requests.list) {
          set({ artifactError: clientError(error, ArtifactErrorCode.Loading) });
        }
      } finally {
        if (request === requests.list) set({ isArtifactsLoading: false });
      }
    },
    async toggleArtifactVisibility(artifact) {
      let visibility: ArtifactVisibility = ArtifactVisibility.Public;
      if (artifact.visibility === ArtifactVisibility.Public) {
        visibility = ArtifactVisibility.Private;
      }
      await _submitArtifact(set, get, ArtifactErrorCode.Saving, async () => {
        const updated = await container
          .get("IArtifactRepository")
          .changeVisibility(artifact.id, visibility);
        set((state) => ({
          artifacts: state.artifacts.map((item) => {
            if (item.id === updated.id) return updated;
            return item;
          }),
        }));
      });
    },
    async deleteArtifact(artifactId) {
      await _submitArtifact(set, get, ArtifactErrorCode.Deleting, async () => {
        await container.get("IArtifactRepository").deleteArtifact(artifactId);
        set((state) => ({
          artifacts: state.artifacts.filter((item) => item.id !== artifactId),
        }));
      });
    },
    async loadUploadTokenStatus() {
      const request = ++requests.token;
      set({
        uploadTokenStatus: undefined,
        revealedUploadToken: undefined,
        uploadTokenError: undefined,
      });
      try {
        const uploadTokenStatus = await container
          .get("IArtifactRepository")
          .getUploadTokenStatus();
        if (request === requests.token) set({ uploadTokenStatus });
      } catch (error) {
        if (request === requests.token) {
          set({
            uploadTokenError: clientError(error, UploadTokenErrorCode.Loading),
          });
        }
      }
    },
    async rotateUploadToken() {
      const { uploadTokenStatus } = get();
      if (!uploadTokenStatus) return;
      await _submitUploadToken(set, get, requests, async () => {
        const created = await container
          .get("IArtifactRepository")
          .rotateUploadToken();
        set({
          uploadTokenStatus: created,
          revealedUploadToken: created.token,
        });
      });
    },
    async revokeUploadToken() {
      const { uploadTokenStatus } = get();
      if (!uploadTokenStatus?.configured) return;
      await _submitUploadToken(set, get, requests, async () => {
        await container.get("IArtifactRepository").revokeUploadToken();
        set({
          uploadTokenStatus: { configured: false },
          revealedUploadToken: undefined,
        });
      });
    },
    hideUploadToken() {
      requests.token += 1;
      set({ revealedUploadToken: undefined });
    },
    async viewArtifact(artifactId) {
      const request = ++requests.view;
      set({ viewedArtifact: undefined, hasViewedArtifactError: false });
      try {
        const viewedArtifact = await container
          .get("IArtifactRepository")
          .getArtifact(artifactId);
        if (request === requests.view) set({ viewedArtifact });
      } catch {
        if (request === requests.view) set({ hasViewedArtifactError: true });
      }
    },
    closeArtifact() {
      requests.view += 1;
      set({ viewedArtifact: undefined, hasViewedArtifactError: false });
    },
    resetArtifacts() {
      requests.list += 1;
      requests.token += 1;
      requests.view += 1;
      set(initialArtifactState);
    },
  };
};

async function _submitUploadToken(
  set: SetOwn<ArtifactService>,
  get: () => AppServices,
  requests: ArtifactRequests,
  send: () => Promise<void>,
) {
  const { isUploadTokenSubmitting } = get();
  if (isUploadTokenSubmitting) return;
  requests.token += 1;
  try {
    set({ isUploadTokenSubmitting: true, uploadTokenError: undefined });
    await send();
  } catch (error) {
    set({
      uploadTokenError: clientError(error, UploadTokenErrorCode.Mutation),
    });
  } finally {
    set({ isUploadTokenSubmitting: false });
  }
}

async function _submitArtifact(
  set: SetOwn<ArtifactService>,
  get: () => AppServices,
  errorCode: ArtifactErrorCode,
  send: () => Promise<void>,
) {
  const { isArtifactSubmitting } = get();
  if (isArtifactSubmitting) return;
  try {
    set({ isArtifactSubmitting: true, artifactError: undefined });
    await send();
    const { isArtifactsLoading, loadArtifacts } = get();
    if (isArtifactsLoading) void loadArtifacts();
  } catch (error) {
    set({ artifactError: clientError(error, errorCode) });
  } finally {
    set({ isArtifactSubmitting: false });
  }
}
