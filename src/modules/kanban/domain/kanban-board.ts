import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";

const DEFAULT_KANBAN_BOARD_NAME = "Kanban";
const MAX_KANBAN_BOARD_NAME_LENGTH = 120;

export interface KanbanBoardConfig {
  id?: string;
  idUser: string;
  name?: string;
  isDefault?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredKanbanBoardConfig extends KanbanBoardConfig {
  id: string;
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
    assertValid(config.idUser, "Kanban board owner is required");
    this.id = config.id ?? uuidv4();
    this.idUser = config.idUser;
    this.name = parseName(config.name ?? DEFAULT_KANBAN_BOARD_NAME);
    this.isDefault = config.isDefault ?? false;
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredKanbanBoardConfig): KanbanBoard {
    return new KanbanBoard(config);
  }

  rename(name: string): void {
    this.name = parseName(name);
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

function parseName(name: string): string {
  const trimmed = name.trim();
  assertValid(
    trimmed && trimmed.length <= MAX_KANBAN_BOARD_NAME_LENGTH,
    `Kanban board name must be present and have at most ${MAX_KANBAN_BOARD_NAME_LENGTH} characters`,
  );
  return trimmed;
}
