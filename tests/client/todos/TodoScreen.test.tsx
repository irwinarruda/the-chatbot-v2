import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { TodoScreen } from "~/client/modules/todos/screens/TodoScreen";
import { useApp } from "~/client/shared/stores/app";
import type { TodoDTO } from "~/contracts/http/todos/todo";

vi.mock("@tanstack/react-router", () => ({
  Outlet: () => null,
  useNavigate: () => vi.fn(),
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/components/terminal/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const initialState = useApp.getState();
const skipsUnseenRows = "[content-visibility:auto]";

function makeTodo(index: number, patch: Partial<TodoDTO> = {}): TodoDTO {
  return {
    id: `todo-${index}`,
    name: `Todo ${index}`,
    description: "",
    status: "Pending",
    createdAt: "2026-07-10T12:00:00.000Z",
    updatedAt: "2026-07-10T12:00:00.000Z",
    ...patch,
  };
}

function renderTodos(todos: TodoDTO[]) {
  useApp.setState({ todos, bootstrapTodos: vi.fn() });
  return render(<TodoScreen search={{}} />);
}

function getRow(name: string) {
  return screen.getByText(name).closest("li");
}

describe("TodoScreen", () => {
  afterEach(() => {
    useApp.setState(initialState, true);
  });

  test("lays out every row of an ordinary list so its scroll position is exact", () => {
    renderTodos(Array.from({ length: 200 }, (_, index) => makeTodo(index)));

    expect(getRow("Todo 0")).not.toHaveClass(skipsUnseenRows);
  });

  test("skips unseen rows of a very long list and reserves a height that fits each one", () => {
    renderTodos([
      ...Array.from({ length: 200 }, (_, index) => makeTodo(index)),
      makeTodo(200, { dueDate: "2026-07-21T12:00:00.000Z" }),
      makeTodo(201, { description: "Review the estimate" }),
    ]);

    expect(getRow("Todo 0")).toHaveClass(
      skipsUnseenRows,
      "[contain-intrinsic-size:auto_2.8rem]",
    );
    expect(getRow("Todo 200")).toHaveClass(
      "[contain-intrinsic-size:auto_4rem]",
    );
    expect(getRow("Todo 201")).toHaveClass(
      "[contain-intrinsic-size:auto_6rem]",
    );
  });
});
