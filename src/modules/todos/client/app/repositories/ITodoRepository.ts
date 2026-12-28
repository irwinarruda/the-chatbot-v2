import type { TodoSearch } from "~/modules/todos/client/parsers/TodoSearch";
import type {
  CreateTodoRequestDTO,
  SaveTodoRequestDTO,
  TodoResponseDTO,
} from "~/modules/todos/contracts/http/todo";

export interface ITodoRepository {
  listTodos(filters?: TodoSearch): Promise<TodoResponseDTO[]>;
  getTodo(id: string): Promise<TodoResponseDTO>;
  createTodo(dto: CreateTodoRequestDTO): Promise<TodoResponseDTO>;
  updateTodo(id: string, dto: SaveTodoRequestDTO): Promise<TodoResponseDTO>;
  deleteTodo(id: string): Promise<void>;
}
