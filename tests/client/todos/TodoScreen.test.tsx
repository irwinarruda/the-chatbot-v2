import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { useApp } from "~/client/shared/stores/app";
import { TodoScreen } from "~/modules/todos/client/screens/TodoScreen";
import type { TodoDTO } from "~/modules/todos/contracts/http/todo";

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

function makeTodo(index: number): TodoDTO {
  return {
    id: `todo-${index}`,
    name: `Todo ${index}`,
    description: "",
    status: "Pending",
    createdAt: "2026-07-10T12:00:00.000Z",
    updatedAt: "2026-07-10T12:00:00.000Z",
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
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    useApp.setState(initialState, true);
  });

  test("lays out every row of an ordinary list so its scroll position is exact", () => {
    renderTodos(Array.from({ length: 200 }, (_, index) => makeTodo(index)));

    expect(getRow("Todo 0")).not.toHaveClass(skipsUnseenRows);
  });

  test("skips unseen rows of a very long list", () => {
    renderTodos(Array.from({ length: 201 }, (_, index) => makeTodo(index)));

    expect(getRow("Todo 0")).toHaveClass(skipsUnseenRows);
  });

  test("reserves the height each row had when the page was left, so going back lands on the same row", () => {
    const todos = Array.from({ length: 201 }, (_, index) => makeTodo(index));
    const { unmount } = renderTodos(todos);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 300, 62.5),
    );
    unmount();
    vi.restoreAllMocks();

    renderTodos([...todos, makeTodo(201)]);

    expect(getRow("Todo 0")?.style.containIntrinsicSize).toBe("auto 62.5px");
    expect(getRow("Todo 201")?.style.containIntrinsicSize).toBeFalsy();
  });
});
