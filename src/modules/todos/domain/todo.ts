import { v4 as uuidv4 } from "uuid";
import type { Message } from "~/modules/chat/domain/message";
import { assertValid } from "~/shared/domain/domain-errors";
import { TodoStatus } from "./todo-status";

export interface TodoConfig {
  id?: string;
  idUser: string;
  idSourceMessage?: string;
  sourceMessage?: Message;
  name: string;
  description?: string;
  dueDate?: Date;
  status?: TodoStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredTodoConfig extends TodoConfig {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Todo {
  id: string;
  idUser: string;
  idSourceMessage?: string;
  sourceMessage?: Message;
  name: string;
  description: string;
  dueDate?: Date;
  status: TodoStatus;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: TodoConfig) {
    assertValid(config.idUser, "Todo owner is required");
    const name = parseName(config.name);
    const dueDate = parseDueDate(config.dueDate);
    const status = parseStatus(config.status ?? TodoStatus.Pending);
    this.id = config.id ?? uuidv4();
    this.idUser = config.idUser;
    this.idSourceMessage = config.idSourceMessage ?? config.sourceMessage?.id;
    this.sourceMessage = config.sourceMessage;
    this.name = name;
    this.description = config.description?.trim() ?? "";
    this.dueDate = dueDate;
    this.status = status;
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredTodoConfig): Todo {
    return new Todo(config);
  }

  rename(name: string): void {
    this.name = parseName(name);
    this.updatedAt = new Date();
  }

  updateDescription(description: string): void {
    this.description = description.trim();
    this.updatedAt = new Date();
  }

  reschedule(dueDate?: Date): void {
    this.dueDate = parseDueDate(dueDate);
    this.updatedAt = new Date();
  }

  updateStatus(status: TodoStatus): void {
    this.status = parseStatus(status);
    this.updatedAt = new Date();
  }

  bindSourceMessage(idSourceMessage: string): void {
    if (!idSourceMessage) return;
    this.idSourceMessage = idSourceMessage;
    this.sourceMessage = undefined;
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      sourceMessage: this.sourceMessage?.toJSON(),
      name: this.name,
      description: this.description,
      dueDate: this.dueDate?.toISOString(),
      status: this.status,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

function parseName(name: string): string {
  const trimmed = name.trim();
  assertValid(
    trimmed && trimmed.length <= 160,
    "Todo name must be present and have at most 160 characters",
  );
  return trimmed;
}

function parseDueDate(dueDate?: Date): Date | undefined {
  assertValid(
    !dueDate || !Number.isNaN(dueDate.getTime()),
    "Todo due date is invalid",
  );
  return dueDate;
}

function parseStatus(status: TodoStatus): TodoStatus {
  assertValid(
    Object.values(TodoStatus).includes(status),
    "Todo status is invalid",
  );
  return status;
}
