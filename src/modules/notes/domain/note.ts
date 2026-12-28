import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";

export interface NoteConfig {
  id?: string;
  idUser: string;
  idSourceMessage?: string;
  name: string;
  markdown?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredNoteConfig extends NoteConfig {
  id: string;
  markdown: string;
  createdAt: Date;
  updatedAt: Date;
}

export const NOTE_EXCERPT_LENGTH = 400;

export interface NoteSummaryDTO {
  id: string;
  name: string;
  excerpt: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Note {
  id: string;
  idUser: string;
  idSourceMessage?: string;
  name: string;
  markdown: string;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: NoteConfig) {
    assertValid(config.idUser, "Note owner is required");
    const name = parseName(config.name);
    this.id = config.id ?? uuidv4();
    this.idUser = config.idUser;
    this.idSourceMessage = config.idSourceMessage;
    this.name = name;
    this.markdown = config.markdown ?? "";
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredNoteConfig): Note {
    return new Note(config);
  }

  rename(name: string): void {
    this.name = parseName(name);
    this.updatedAt = new Date();
  }

  replaceMarkdown(markdown: string): void {
    this.markdown = markdown;
    this.updatedAt = new Date();
  }

  appendMarkdown(markdown: string): void {
    assertValid(markdown.trim(), "Note addition is required");
    if (!this.markdown.trim()) {
      this.markdown = markdown;
    } else {
      this.markdown = `${this.markdown}\n\n${markdown}`;
    }
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      markdown: this.markdown,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

function parseName(name: string): string {
  const trimmed = name.trim();
  assertValid(
    trimmed && trimmed.length <= 160,
    "Note name must be present and have at most 160 characters",
  );
  return trimmed;
}
