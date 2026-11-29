import { v4 as uuidv4 } from "uuid";
import { ValidationException } from "~/domain/shared/domain-errors";

export const MAX_KANBAN_CARD_TITLE_LENGTH = 160;
export const MAX_KANBAN_CARD_DESCRIPTION_LENGTH = 20_000;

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

export interface RestoredKanbanCardConfig {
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
    if (!config.idBoard) {
      throw new ValidationException("Kanban card board is required");
    }
    if (!config.idColumn) {
      throw new ValidationException("Kanban card column is required");
    }
    const title = validateCardTitle(config.title);
    const description = validateCardDescription(config.description ?? "");
    validateCardDueDate(config.dueDate);
    validateCardPosition(config.position);
    this.id = config.id ?? uuidv4();
    this.idBoard = config.idBoard;
    this.idColumn = config.idColumn;
    this.title = title;
    this.description = description;
    this.dueDate = config.dueDate;
    this.position = config.position;
    this.tagIds = deduplicateTagIds(config.tagIds ?? []);
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanCardConfig): KanbanCard {
    return new KanbanCard(config);
  }

  rename(title: string): void {
    this.title = validateCardTitle(title);
    this.updatedAt = new Date();
  }

  updateDescription(description: string): void {
    this.description = validateCardDescription(description);
    this.updatedAt = new Date();
  }

  reschedule(dueDate?: Date): void {
    validateCardDueDate(dueDate);
    this.dueDate = dueDate;
    this.updatedAt = new Date();
  }

  moveTo(idColumn: string, position: number): void {
    if (!idColumn) {
      throw new ValidationException("Kanban card column is required");
    }
    validateCardPosition(position);
    this.idColumn = idColumn;
    this.position = position;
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

function validateCardTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed || trimmed.length > MAX_KANBAN_CARD_TITLE_LENGTH) {
    throw new ValidationException(
      `Kanban card title must be present and have at most ${MAX_KANBAN_CARD_TITLE_LENGTH} characters`,
    );
  }
  return trimmed;
}

function validateCardDescription(description: string): string {
  if (description.length > MAX_KANBAN_CARD_DESCRIPTION_LENGTH) {
    throw new ValidationException(
      `Kanban card description must have at most ${MAX_KANBAN_CARD_DESCRIPTION_LENGTH} characters`,
    );
  }
  return description;
}

function validateCardDueDate(dueDate?: Date): void {
  if (dueDate && Number.isNaN(dueDate.getTime())) {
    throw new ValidationException("Kanban card due date is invalid");
  }
}

function validateCardPosition(position: number): void {
  if (!Number.isInteger(position) || position < 0) {
    throw new ValidationException(
      "Kanban card position must be a non-negative integer",
    );
  }
}

function deduplicateTagIds(tagIds: string[]): string[] {
  return [...new Set(tagIds.filter((tagId) => tagId.trim().length > 0))];
}
