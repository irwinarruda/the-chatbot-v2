import type { Message } from "~/modules/chat/domain/message";
import type { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import { Todo } from "~/modules/todos/domain/todo";
import type {
  CreateTodoDTO,
  TodoFiltersDTO,
  UpdateTodoDTO,
} from "~/modules/todos/domain/todo-commands";
import { TodoDueFilter } from "~/modules/todos/domain/todo-due-filter";
import { TodoStatus } from "~/modules/todos/domain/todo-status";
import type {
  TodoRecord,
  TodoRepository,
} from "~/modules/todos/server/repositories/todo.repository";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import { assertValid } from "~/shared/domain/domain-errors";

export class TodoService {
  constructor(
    private readonly todos: TodoRepository,
    private readonly chats: ChatRepository,
  ) {}

  async listTodos(
    idUser: string,
    filters: TodoFiltersDTO = {},
  ): Promise<Todo[]> {
    assertFilters(filters);
    return this.restoreTodos(idUser, await this.todos.list(idUser, filters));
  }

  async getTodoById(idUser: string, id: string): Promise<Todo> {
    const record = await this.todos.get(idUser, id);
    if (!record) throw new NotFoundException("Todo not found");
    const [todo] = await this.restoreTodos(idUser, [record]);
    return todo;
  }

  async createTodo(dto: CreateTodoDTO): Promise<Todo> {
    const todo = new Todo(dto);
    await this.todos.create(todo);
    return this.getTodoById(todo.idUser, todo.id);
  }

  async createTodos(dtos: CreateTodoDTO[]): Promise<Todo[]> {
    const todos = dtos.map((dto) => new Todo(dto));
    await this.todos.createMany(todos);
    return Promise.all(
      todos.map((todo) => this.getTodoById(todo.idUser, todo.id)),
    );
  }

  async updateTodo(dto: UpdateTodoDTO): Promise<Todo> {
    const todo = await this.getTodoById(dto.idUser, dto.id);
    if (dto.name !== undefined) todo.rename(dto.name);
    if (dto.description !== undefined) todo.updateDescription(dto.description);
    if (dto.dueDate !== undefined) {
      todo.reschedule(dto.dueDate ?? undefined);
    }
    if (dto.status !== undefined) todo.updateStatus(dto.status);
    await this.todos.save(todo);
    return this.getTodoById(todo.idUser, todo.id);
  }

  async deleteTodo(idUser: string, id: string): Promise<void> {
    const isDeleted = await this.todos.delete(idUser, id);
    if (!isDeleted) throw new NotFoundException("Todo not found");
  }

  private async restoreTodos(
    idUser: string,
    records: TodoRecord[],
  ): Promise<Todo[]> {
    const sourceMessageIds = [
      ...new Set(
        records
          .map((record) => record.idSourceMessage)
          .filter((id) => id !== undefined),
      ),
    ];
    let sourceMessages: Message[] = [];
    if (sourceMessageIds.length > 0) {
      sourceMessages = await this.chats.getMessagesByIds(
        idUser,
        sourceMessageIds,
      );
    }
    const messagesById = new Map(
      sourceMessages.map((message) => [message.id, message]),
    );
    return records.map((record) =>
      Todo.restore({
        ...record,
        sourceMessage: messagesById.get(record.idSourceMessage ?? ""),
      }),
    );
  }
}

function assertFilters({ status, due, dueDate }: TodoFiltersDTO): void {
  assertValid(
    !status || Object.values(TodoStatus).includes(status),
    "Todo status is invalid",
  );
  assertValid(
    !due || Object.values(TodoDueFilter).includes(due),
    "Todo due filter is invalid",
  );
  assertValid(
    !dueDate || !Number.isNaN(dueDate.getTime()),
    "Todo due date filter is invalid",
  );
}
