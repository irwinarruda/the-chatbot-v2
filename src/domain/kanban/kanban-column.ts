import { v4 as uuidv4 } from "uuid";
import { ValidationException } from "~/domain/shared/domain-errors";

export const MAX_KANBAN_COLUMN_NAME_LENGTH = 80;
export const DEFAULT_KANBAN_COLUMN_NAMES = [
  "To Do",
  "In Progress",
  "Done",
] as const;

export const DEFAULT_KANBAN_COLUMN_NAMES_BY_LOCALE = {
  en: DEFAULT_KANBAN_COLUMN_NAMES,
  "pt-BR": ["A Fazer", "Em Andamento", "Concluído"],
} as const;

export type KanbanDefaultLocale =
  keyof typeof DEFAULT_KANBAN_COLUMN_NAMES_BY_LOCALE;

export interface KanbanColumnConfig {
  id?: string;
  idBoard: string;
  name: string;
  position: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanColumnConfig {
  id: string;
  idBoard: string;
  name: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

export class KanbanColumn {
  id: string;
  idBoard: string;
  name: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: KanbanColumnConfig) {
    if (!config.idBoard) {
      throw new ValidationException("Kanban column board is required");
    }
    const name = validateColumnName(config.name);
    validateColumnPosition(config.position);
    this.id = config.id ?? uuidv4();
    this.idBoard = config.idBoard;
    this.name = name;
    this.position = config.position;
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanColumnConfig): KanbanColumn {
    return new KanbanColumn(config);
  }

  rename(name: string): void {
    this.name = validateColumnName(name);
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      position: this.position,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

function validateColumnName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_KANBAN_COLUMN_NAME_LENGTH) {
    throw new ValidationException(
      `Kanban column name must be present and have at most ${MAX_KANBAN_COLUMN_NAME_LENGTH} characters`,
    );
  }
  return trimmed;
}

function validateColumnPosition(position: number): void {
  if (!Number.isInteger(position) || position < 0) {
    throw new ValidationException(
      "Kanban column position must be a non-negative integer",
    );
  }
}
