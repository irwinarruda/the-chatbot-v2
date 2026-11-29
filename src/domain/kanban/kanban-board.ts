import { v4 as uuidv4 } from "uuid";
import { ValidationException } from "~/domain/shared/domain-errors";

export const DEFAULT_KANBAN_BOARD_NAME = "Kanban";
export const MAX_KANBAN_BOARD_NAME_LENGTH = 120;

export interface KanbanBoardConfig {
  id?: string;
  idUser: string;
  name?: string;
  isDefault?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanBoardConfig {
  id: string;
  idUser: string;
  name: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class KanbanBoard {
  id: string;
  idUser: string;
  name: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: KanbanBoardConfig) {
    if (!config.idUser) {
      throw new ValidationException("Kanban board owner is required");
    }
    const name = validateBoardName(config.name ?? DEFAULT_KANBAN_BOARD_NAME);
    this.id = config.id ?? uuidv4();
    this.idUser = config.idUser;
    this.name = name;
    this.isDefault = config.isDefault ?? false;
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanBoardConfig): KanbanBoard {
    return new KanbanBoard(config);
  }

  rename(name: string): void {
    this.name = validateBoardName(name);
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      name: this.name,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

function validateBoardName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_KANBAN_BOARD_NAME_LENGTH) {
    throw new ValidationException(
      `Kanban board name must be present and have at most ${MAX_KANBAN_BOARD_NAME_LENGTH} characters`,
    );
  }
  return trimmed;
}
