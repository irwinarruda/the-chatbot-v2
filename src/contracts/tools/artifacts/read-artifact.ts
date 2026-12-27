import { z } from "zod";
import { ArtifactIdDTO } from "~/contracts/http/artifacts/artifact";

export const ReadArtifactToolDTO = z.object({
  artifact_id: ArtifactIdDTO.describe(
    "Exact artifact ID returned by list_artifacts or publish_artifact",
  ),
});

export type ReadArtifactToolDTO = z.infer<typeof ReadArtifactToolDTO>;
