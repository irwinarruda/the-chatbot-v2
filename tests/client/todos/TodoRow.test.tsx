import { fireEvent, render, screen } from "@testing-library/react";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { TodoRow } from "~/modules/todos/client/screens/TodoScreen/TodoRow";
import type { TodoDTO } from "~/modules/todos/contracts/http/todo";

const todo: TodoDTO = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Quarterly tax payment",
  description: "Review the estimate and schedule payment.",
  dueDate: "2026-07-21T12:00:00.000Z",
  status: "Pending",
  createdAt: "2026-07-10T12:00:00.000Z",
  updatedAt: "2026-07-10T12:00:00.000Z",
};

const onToggleStatus = vi.fn();

function renderTodoRow(
  locale: "en" | "pt-BR",
  value: TodoDTO = todo,
  isUnsaved = false,
) {
  return render(
    <TodoRow
      isUnsaved={isUnsaved}
      locale={locale}
      onOpen={() => undefined}
      onToggleStatus={onToggleStatus}
      t={getDictionary(locale).todoPage}
      todo={value}
    />,
  );
}

describe("TodoRow", () => {
  afterEach(() => {
    onToggleStatus.mockClear();
    vi.useRealTimers();
  });

  test("formats upcoming due dates with the selected application locale", () => {
    vi.useFakeTimers({ now: new Date(2026, 6, 1, 9) });
    const view = renderTodoRow("en");

    expect(screen.getByText("Due Jul 21")).toBeVisible();

    view.unmount();
    renderTodoRow("pt-BR");

    expect(screen.getByText("Vence 21 de jul.")).toBeVisible();
  });

  test("flags a pending task due today and one past its due date", () => {
    vi.useFakeTimers({ now: new Date(2026, 6, 21, 9) });
    const view = renderTodoRow("en");

    expect(screen.getByText("Due today")).toBeVisible();

    view.unmount();
    vi.setSystemTime(new Date(2026, 6, 25, 9));
    renderTodoRow("en");

    expect(screen.getByText("Overdue · Jul 21")).toBeVisible();
  });

  test("marks a tick that is not saved yet", () => {
    const view = renderTodoRow("en", todo, true);

    expect(screen.getByRole("img", { name: "Saving..." })).toBeVisible();

    view.unmount();
    renderTodoRow("en");

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  test("ignores the second tap of a double tap, which lands on the next todo", () => {
    renderTodoRow("en");
    const checkbox = screen.getByRole("checkbox");

    fireEvent.click(checkbox, { detail: 2 });
    expect(onToggleStatus).not.toHaveBeenCalled();

    fireEvent.click(checkbox, { detail: 1 });
    expect(onToggleStatus).toHaveBeenCalledOnce();
  });

  test("does not flag a completed task as overdue", () => {
    vi.useFakeTimers({ now: new Date(2026, 6, 25, 9) });
    renderTodoRow("en", { ...todo, status: "Completed" });

    expect(screen.getByText("Due Jul 21")).toBeVisible();
  });
});
