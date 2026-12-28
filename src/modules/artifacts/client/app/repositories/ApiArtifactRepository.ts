import type { ApiClient } from "~/client/shared/app/gateways/ApiClient";
import type { IArtifactRepository } from "~/modules/artifacts/client/app/repositories/IArtifactRepository";
import { artifactEndpoints } from "~/modules/artifacts/contracts/http/artifact-endpoints";
import type { ArtifactVisibility } from "~/modules/artifacts/domain/artifact-visibility";

export class ApiArtifactRepository implements IArtifactRepository {
  constructor(private readonly client: ApiClient) {}

  async listArtifacts() {
    const { artifacts } = await this.client.call(artifactEndpoints.list, {});
    return artifacts;
  }

  async getArtifact(artifactId: string) {
    const { artifact } = await this.client.call(artifactEndpoints.view, {
      params: { artifactId },
    });
    return artifact;
  }

  async changeVisibility(artifactId: string, visibility: ArtifactVisibility) {
    return this.client.call(artifactEndpoints.changeVisibility, {
      params: { artifactId },
      body: { visibility },
    });
  }

  async deleteArtifact(artifactId: string) {
    await this.client.call(artifactEndpoints.delete, {
      params: { artifactId },
    });
  }

  async getUploadTokenStatus() {
    return this.client.call(artifactEndpoints.getUploadTokenStatus, {});
  }

  async rotateUploadToken() {
    return this.client.call(artifactEndpoints.rotateUploadToken, {});
  }

  async revokeUploadToken() {
    await this.client.call(artifactEndpoints.revokeUploadToken, {});
  }
}
