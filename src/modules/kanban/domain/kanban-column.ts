import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";
import type { Locale } from "~/shared/domain/prefs";

export const MAX_KANBAN_COLUMN_NAME_LENGTH = 80;
export const DEFAULT_KANBAN_COLUMN_NAMES: Record<Locale, readonly string[]> = {
  en: ["To Do", "In Progress", "Done"],
  "pt-BR": ["A Fazer", "Em Andamento", "Concluído"],
};

export interface KanbanColumnConfig {
  id?: string;
  idBoard: string;
  name: string;
  position: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanColumnConfig extends KanbanColumnConfig {
  id: string;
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
    assertValid(config.idBoard, "Kanban column board is required");
    this.id = config.id ?? uuidv4();
    this.idBoard = config.idBoard;
    this.name = parseName(config.name);
    this.position = parsePosition(config.position);
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanColumnConfig): KanbanColumn {
    return new KanbanColumn(config);
  }

  rename(name: string): void {
    this.name = parseName(name);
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

function parseName(name: string): string {
  const trimmed = name.trim();
  assertValid(
    trimmed && trimmed.length <= MAX_KANBAN_COLUMN_NAME_LENGTH,
    `Kanban column name must be present and have at most ${MAX_KANBAN_COLUMN_NAME_LENGTH} characters`,
  );
  return trimmed;
}

function parsePosition(position: number): number {
  assertValid(
    Number.isInteger(position) && position >= 0,
    "Kanban column position must be a non-negative integer",
  );
  return position;
}
