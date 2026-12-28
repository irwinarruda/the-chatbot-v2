import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";

export const MAX_KANBAN_CARD_TITLE_LENGTH = 160;
export const MAX_KANBAN_CARD_DESCRIPTION_LENGTH = 20_000;
const MAX_KANBAN_CARD_DUE_YEAR = 9999;

export interface KanbanCardConfig {
  id?: string;
  idBoard: string;
  idColumn: string;
  title: string;
  description?: string;
  dueDate?: Date;
  position: number;
  tagIds?: string[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanCardConfig extends KanbanCardConfig {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export class KanbanCard {
  id: string;
  idBoard: string;
  idColumn: string;
  title: string;
  description: string;
  dueDate?: Date;
  position: number;
  tagIds: string[];
  createdAt: Date;
  updatedAt: Date;

  constructor(config: KanbanCardConfig) {
    assertValid(config.idBoard, "Kanban card board is required");
    this.id = config.id ?? uuidv4();
    this.idBoard = config.idBoard;
    this.idColumn = parseColumnId(config.idColumn);
    this.title = parseTitle(config.title);
    this.description = parseDescription(config.description ?? "");
    this.dueDate = parseDueDate(config.dueDate);
    this.position = parseKanbanCardPosition(config.position);
    this.tagIds = deduplicateTagIds(config.tagIds ?? []);
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanCardConfig): KanbanCard {
    return new KanbanCard(config);
  }

  rename(title: string): void {
    this.title = parseTitle(title);
    this.updatedAt = new Date();
  }

  updateDescription(description: string): void {
    this.description = parseDescription(description);
    this.updatedAt = new Date();
  }

  reschedule(dueDate?: Date): void {
    this.dueDate = parseDueDate(dueDate);
    this.updatedAt = new Date();
  }

  moveTo(idColumn: string, position: number): void {
    const nextColumnId = parseColumnId(idColumn);
    this.position = parseKanbanCardPosition(position);
    this.idColumn = nextColumnId;
    this.updatedAt = new Date();
  }

  setTags(tagIds: string[]): void {
    this.tagIds = deduplicateTagIds(tagIds);
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      columnId: this.idColumn,
      title: this.title,
      description: this.description,
      dueDate: this.dueDate?.toISOString(),
      position: this.position,
      tagIds: [...this.tagIds],
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

export function parseKanbanCardPosition(position: number): number {
  assertValid(
    Number.isInteger(position) && position >= 0,
    "Kanban card position must be a non-negative integer",
  );
  return position;
}

function parseColumnId(idColumn: string): string {
  assertValid(idColumn, "Kanban card column is required");
  return idColumn;
}

function parseTitle(title: string): string {
  const trimmed = title.trim();
  assertValid(
    trimmed && trimmed.length <= MAX_KANBAN_CARD_TITLE_LENGTH,
    `Kanban card title must be present and have at most ${MAX_KANBAN_CARD_TITLE_LENGTH} characters`,
  );
  return trimmed;
}

function parseDescription(description: string): string {
  assertValid(
    description.length <= MAX_KANBAN_CARD_DESCRIPTION_LENGTH,
    `Kanban card description must have at most ${MAX_KANBAN_CARD_DESCRIPTION_LENGTH} characters`,
  );
  return description;
}

function parseDueDate(dueDate?: Date): Date | undefined {
  assertValid(
    !dueDate || !Number.isNaN(dueDate.getTime()),
    "Kanban card due date is invalid",
  );
  assertValid(
    !dueDate || dueDate.getUTCFullYear() <= MAX_KANBAN_CARD_DUE_YEAR,
    "Kanban card due date must have a four-digit year",
  );
  return dueDate;
}

function deduplicateTagIds(tagIds: string[]): string[] {
  return [...new Set(tagIds.filter((tagId) => tagId.trim().length > 0))];
}
