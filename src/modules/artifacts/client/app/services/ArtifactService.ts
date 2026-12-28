import { container } from "~/client/shared/container";
import { type ApiError, clientError } from "~/client/shared/error/ApiError";
import type { ServiceCreator } from "~/client/shared/stores/app";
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

export interface ArtifactService {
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
  loadArtifacts: () => Promise<void>;
  toggleArtifactVisibility: (artifact: ArtifactDTO) => Promise<void>;
  deleteArtifact: (artifactId: string) => Promise<void>;
  loadUploadTokenStatus: () => Promise<void>;
  hideUploadToken: () => void;
  rotateUploadToken: () => Promise<void>;
  revokeUploadToken: () => Promise<void>;
  viewArtifact: (artifactId: string) => Promise<void>;
  closeArtifact: () => void;
  resetArtifacts: () => void;
}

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

export const createArtifactService: ServiceCreator<ArtifactService> = (
  set,
  get,
) => {
  let listRequest = 0;
  let tokenRequest = 0;
  let viewRequest = 0;
  async function submitArtifact(
    errorCode: ArtifactErrorCode,
    send: () => Promise<void>,
  ) {
    const { isArtifactSubmitting } = get();
    if (isArtifactSubmitting) return;
    set({ isArtifactSubmitting: true, artifactError: undefined });
    try {
      await send();
      const { isArtifactsLoading, loadArtifacts } = get();
      if (isArtifactsLoading) void loadArtifacts();
    } catch (error) {
      set({ artifactError: clientError(error, errorCode) });
    } finally {
      set({ isArtifactSubmitting: false });
    }
  }
  async function submitUploadToken(send: () => Promise<void>) {
    const { isUploadTokenSubmitting } = get();
    if (isUploadTokenSubmitting) return;
    tokenRequest += 1;
    set({ isUploadTokenSubmitting: true, uploadTokenError: undefined });
    try {
      await send();
    } catch (error) {
      set({
        uploadTokenError: clientError(error, UploadTokenErrorCode.Mutation),
      });
    } finally {
      set({ isUploadTokenSubmitting: false });
    }
  }
  return {
    ...initialArtifactState,
    async loadArtifacts() {
      const request = ++listRequest;
      set({ isArtifactsLoading: true, artifactError: undefined });
      try {
        const artifacts = await container
          .get("IArtifactRepository")
          .listArtifacts();
        if (request === listRequest) set({ artifacts });
      } catch (error) {
        if (request === listRequest) {
          set({ artifactError: clientError(error, ArtifactErrorCode.Loading) });
        }
      } finally {
        if (request === listRequest) set({ isArtifactsLoading: false });
      }
    },
    async toggleArtifactVisibility(artifact) {
      let visibility: ArtifactVisibility = ArtifactVisibility.Public;
      if (artifact.visibility === ArtifactVisibility.Public) {
        visibility = ArtifactVisibility.Private;
      }
      await submitArtifact(ArtifactErrorCode.Saving, async () => {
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
      await submitArtifact(ArtifactErrorCode.Deleting, async () => {
        await container.get("IArtifactRepository").deleteArtifact(artifactId);
        set((state) => ({
          artifacts: state.artifacts.filter((item) => item.id !== artifactId),
        }));
      });
    },
    async loadUploadTokenStatus() {
      const request = ++tokenRequest;
      set({
        uploadTokenStatus: undefined,
        revealedUploadToken: undefined,
        uploadTokenError: undefined,
      });
      try {
        const uploadTokenStatus = await container
          .get("IArtifactRepository")
          .getUploadTokenStatus();
        if (request === tokenRequest) set({ uploadTokenStatus });
      } catch (error) {
        if (request === tokenRequest) {
          set({
            uploadTokenError: clientError(error, UploadTokenErrorCode.Loading),
          });
        }
      }
    },
    async rotateUploadToken() {
      const { uploadTokenStatus } = get();
      if (!uploadTokenStatus) return;
      await submitUploadToken(async () => {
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
      await submitUploadToken(async () => {
        await container.get("IArtifactRepository").revokeUploadToken();
        set({
          uploadTokenStatus: { configured: false },
          revealedUploadToken: undefined,
        });
      });
    },
    hideUploadToken() {
      tokenRequest += 1;
      set({ revealedUploadToken: undefined });
    },
    async viewArtifact(artifactId) {
      const request = ++viewRequest;
      set({ viewedArtifact: undefined, hasViewedArtifactError: false });
      try {
        const viewedArtifact = await container
          .get("IArtifactRepository")
          .getArtifact(artifactId);
        if (request === viewRequest) set({ viewedArtifact });
      } catch {
        if (request === viewRequest) set({ hasViewedArtifactError: true });
      }
    },
    closeArtifact() {
      viewRequest += 1;
      set({ viewedArtifact: undefined, hasViewedArtifactError: false });
    },
    resetArtifacts() {
      listRequest += 1;
      tokenRequest += 1;
      viewRequest += 1;
      set(initialArtifactState);
    },
  };
};
