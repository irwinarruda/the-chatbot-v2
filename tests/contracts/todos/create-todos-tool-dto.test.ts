import { createTodos } from "~/modules/todos/contracts/tools/create-todos";

describe("CreateTodosToolDTO", () => {
  test("rejects an empty todo list", () => {
    expect(() => createTodos.inputSchema.parse({ todos: [] })).toThrow();
  });
});
