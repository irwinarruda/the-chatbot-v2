import { v4 as uuidv4 } from "uuid";
import { ValidationException } from "~/domain/shared/domain-errors";
import { isKanbanTagColor, type KanbanTagColor } from "./kanban-tag-color";

export const MAX_KANBAN_TAG_NAME_LENGTH = 40;

export interface KanbanTagConfig {
  id?: string;
  idBoard: string;
  name: string;
  color: KanbanTagColor;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanTagConfig {
  id: string;
  idBoard: string;
  name: string;
  color: KanbanTagColor;
  createdAt: Date;
  updatedAt: Date;
}

export class KanbanTag {
  id: string;
  idBoard: string;
  name: string;
  color: KanbanTagColor;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: KanbanTagConfig) {
    if (!config.idBoard) {
      throw new ValidationException("Kanban tag board is required");
    }
    const name = validateTagName(config.name);
    validateTagColor(config.color);
    this.id = config.id ?? uuidv4();
    this.idBoard = config.idBoard;
    this.name = name;
    this.color = config.color;
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanTagConfig): KanbanTag {
    return new KanbanTag(config);
  }

  rename(name: string): void {
    this.name = validateTagName(name);
    this.updatedAt = new Date();
  }

  recolor(color: KanbanTagColor): void {
    validateTagColor(color);
    this.color = color;
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      color: this.color,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

function validateTagName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_KANBAN_TAG_NAME_LENGTH) {
    throw new ValidationException(
      `Kanban tag name must be present and have at most ${MAX_KANBAN_TAG_NAME_LENGTH} characters`,
    );
  }
  return trimmed;
}

function validateTagColor(color: string): void {
  if (!isKanbanTagColor(color)) {
    throw new ValidationException("Kanban tag color is invalid");
  }
}
