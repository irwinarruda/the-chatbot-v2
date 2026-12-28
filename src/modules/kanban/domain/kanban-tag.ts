import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";
import { KanbanTagColor } from "./kanban-tag-color";

export const MAX_KANBAN_TAG_NAME_LENGTH = 40;

export interface KanbanTagConfig {
  id?: string;
  idBoard: string;
  name: string;
  color: KanbanTagColor;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanTagConfig extends KanbanTagConfig {
  id: string;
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
    assertValid(config.idBoard, "Kanban tag board is required");
    this.id = config.id ?? uuidv4();
    this.idBoard = config.idBoard;
    this.name = parseName(config.name);
    this.color = parseColor(config.color);
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanTagConfig): KanbanTag {
    return new KanbanTag(config);
  }

  rename(name: string): void {
    this.name = parseName(name);
    this.updatedAt = new Date();
  }

  recolor(color: KanbanTagColor): void {
    this.color = parseColor(color);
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

function parseName(name: string): string {
  const trimmed = name.trim();
  assertValid(
    trimmed && trimmed.length <= MAX_KANBAN_TAG_NAME_LENGTH,
    `Kanban tag name must be present and have at most ${MAX_KANBAN_TAG_NAME_LENGTH} characters`,
  );
  return trimmed;
}

function parseColor(color: KanbanTagColor): KanbanTagColor {
  assertValid(
    Object.values(KanbanTagColor).includes(color),
    "Kanban tag color is invalid",
  );
  return color;
}
