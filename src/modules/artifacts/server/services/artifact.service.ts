import type { PublishArtifactRequestDTO } from "~/modules/artifacts/contracts/http/artifact";
import {
  Artifact,
  type ArtifactSummaryDTO,
} from "~/modules/artifacts/domain/artifact";
import type {
  ArtifactUploadTokenStatusDTO,
  CreatedArtifactUploadTokenDTO,
  ReplaceArtifactDTO,
} from "~/modules/artifacts/domain/artifact-commands";
import { ArtifactVisibility } from "~/modules/artifacts/domain/artifact-visibility";
import type {
  ArtifactRepository,
  ArtifactSnapshot,
} from "~/modules/artifacts/server/repositories/artifact.repository";
import type { ArtifactUploadTokenRepository } from "~/modules/artifacts/server/repositories/artifact-upload-token.repository";
import { createSecret } from "~/modules/identity/server/utils/secrets";
import {
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from "~/server/shared/errors/application-errors";

const UPLOAD_TOKEN_PATTERN = /^tca_[A-Za-z0-9_-]{43}$/;

export class ArtifactService {
  constructor(
    private readonly artifacts: ArtifactRepository,
    private readonly uploadTokens: ArtifactUploadTokenRepository,
    private readonly compileArtifact: typeof compileArtifactLazily,
    private readonly clock: () => Date,
  ) {}

  async publishArtifact(
    idUser: string,
    dto: PublishArtifactRequestDTO,
  ): Promise<Artifact> {
    const compiled = await this.compileArtifact(dto.html, dto.title);
    const artifact = new Artifact({
      idUser,
      title: dto.title,
      visibility: dto.visibility,
      sourceHtml: dto.html,
      renderedHtml: compiled.html,
      rendererVersion: compiled.rendererVersion,
    });
    await this.artifacts.create(artifact);
    return this.getOwnedArtifact(artifact.idUser, artifact.id);
  }

  async replaceArtifact(
    idUser: string,
    artifactId: string,
    dto: ReplaceArtifactDTO,
  ): Promise<Artifact> {
    const { artifact, concurrencyToken } = await this.getOwnedSnapshot(
      idUser,
      artifactId,
    );
    const compiled = await this.compileArtifact(dto.html, dto.title);
    artifact.replace({
      title: dto.title,
      visibility: dto.visibility ?? artifact.visibility,
      sourceHtml: dto.html,
      renderedHtml: compiled.html,
      rendererVersion: compiled.rendererVersion,
    });
    const replaced = await this.artifacts.replace(artifact, concurrencyToken);
    if (!replaced) {
      throw new ConflictException(
        "The artifact changed while this replacement was being prepared.",
        "Load the current artifact and publish the replacement again.",
      );
    }
    return replaced;
  }

  async listArtifacts(idUser: string): Promise<ArtifactSummaryDTO[]> {
    return this.artifacts.list(idUser);
  }

  async getOwnedArtifact(
    idUser: string,
    artifactId: string,
  ): Promise<Artifact> {
    const { artifact } = await this.getOwnedSnapshot(idUser, artifactId);
    return artifact;
  }

  async getArtifactForViewer(
    artifactId: string,
    viewerUserId?: string,
  ): Promise<Artifact> {
    const artifact = await this.artifacts.get(artifactId);
    if (!artifact) throw new NotFoundException("Artifact not found");
    if (
      artifact.visibility === ArtifactVisibility.Private &&
      artifact.idUser !== viewerUserId
    ) {
      throw new NotFoundException("Artifact not found");
    }
    return artifact;
  }

  async changeVisibility(
    idUser: string,
    artifactId: string,
    visibility: ArtifactVisibility,
  ): Promise<ArtifactSummaryDTO> {
    const updated = await this.artifacts.saveVisibility(
      idUser,
      artifactId,
      visibility,
      this.clock(),
    );
    if (!updated) throw new NotFoundException("Artifact not found");
    return updated;
  }

  async deleteArtifact(idUser: string, artifactId: string): Promise<void> {
    const isDeleted = await this.artifacts.delete(idUser, artifactId);
    if (!isDeleted) throw new NotFoundException("Artifact not found");
  }

  async rotateUploadToken(
    idUser: string,
  ): Promise<CreatedArtifactUploadTokenDTO> {
    const token = createSecret("tca_");
    const createdAt = this.clock();
    await this.uploadTokens.create(idUser, token, createdAt);
    return { configured: true, token, createdAt };
  }

  async getUploadTokenStatus(
    idUser: string,
  ): Promise<ArtifactUploadTokenStatusDTO> {
    return this.uploadTokens.getStatus(idUser);
  }

  async revokeUploadToken(idUser: string): Promise<void> {
    await this.uploadTokens.delete(idUser);
  }

  async authenticateUploadToken(token: string): Promise<string> {
    const normalizedToken = token.trim();
    if (!UPLOAD_TOKEN_PATTERN.test(normalizedToken)) {
      throw createUploadTokenError();
    }
    const idUser = await this.uploadTokens.use(normalizedToken, this.clock());
    if (!idUser) throw createUploadTokenError();
    return idUser;
  }

  private async getOwnedSnapshot(
    idUser: string,
    artifactId: string,
  ): Promise<ArtifactSnapshot> {
    const snapshot = await this.artifacts.getOwnedSnapshot(idUser, artifactId);
    if (!snapshot) throw new NotFoundException("Artifact not found");
    return snapshot;
  }
}

function createUploadTokenError(): UnauthorizedException {
  return new UnauthorizedException(
    "The artifact upload token is invalid.",
    "Rotate the token from the artifacts page and try again.",
  );
}

export async function compileArtifactLazily(sourceHtml: string, title: string) {
  const { compileArtifactHtml } = await import(
    "~/modules/artifacts/server/utils/artifact-html-compiler"
  );
  return compileArtifactHtml(sourceHtml, title);
}
