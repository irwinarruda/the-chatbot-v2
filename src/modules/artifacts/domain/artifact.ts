import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";
import type { ArtifactVisibility } from "./artifact-visibility";

export interface ArtifactConfig {
  id?: string;
  idUser: string;
  title: string;
  visibility: ArtifactVisibility;
  sourceHtml: string;
  renderedHtml: string;
  rendererVersion: string;
  version?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredArtifactConfig extends ArtifactConfig {
  id: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export type ArtifactSummaryDTO = Pick<
  Artifact,
  "id" | "title" | "visibility" | "version" | "createdAt" | "updatedAt"
>;

export class Artifact {
  id: string;
  idUser: string;
  title: string;
  visibility: ArtifactVisibility;
  sourceHtml: string;
  renderedHtml: string;
  rendererVersion: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: ArtifactConfig) {
    assertValid(config.idUser, "Artifact owner is required");
    const title = parseTitle(config.title);
    assertArtifactHtml(config.sourceHtml, config.renderedHtml);
    this.id = config.id ?? uuidv4();
    this.idUser = config.idUser;
    this.title = title;
    this.visibility = config.visibility;
    this.sourceHtml = config.sourceHtml;
    this.renderedHtml = config.renderedHtml;
    this.rendererVersion = config.rendererVersion;
    this.version = config.version ?? 1;
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredArtifactConfig): Artifact {
    return new Artifact(config);
  }

  replace(
    config: Pick<
      ArtifactConfig,
      "title" | "visibility" | "sourceHtml" | "renderedHtml" | "rendererVersion"
    >,
  ): void {
    const title = parseTitle(config.title);
    assertArtifactHtml(config.sourceHtml, config.renderedHtml);
    this.title = title;
    this.visibility = config.visibility;
    this.sourceHtml = config.sourceHtml;
    this.renderedHtml = config.renderedHtml;
    this.rendererVersion = config.rendererVersion;
    this.version += 1;
    this.updatedAt = new Date();
  }
}

function parseTitle(title: string): string {
  const trimmed = title.trim();
  assertValid(
    trimmed && trimmed.length <= 160,
    "Artifact title must be present and have at most 160 characters",
  );
  return trimmed;
}

function assertArtifactHtml(sourceHtml: string, renderedHtml: string): void {
  assertValid(sourceHtml.trim(), "Artifact HTML is required");
  assertValid(renderedHtml.trim(), "Rendered artifact HTML is required");
}
