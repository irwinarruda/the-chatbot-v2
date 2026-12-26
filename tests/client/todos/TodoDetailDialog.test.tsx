import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { TodoDetailDialog } from "~/client/modules/todos/components/TodoDetailDialog";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import type { TodoDTO } from "~/contracts/http/todos/todo";

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

const todo: TodoDTO = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Quarterly tax payment",
  description: "Old text",
  status: "Completed",
  createdAt: "2026-07-10T12:00:00.000Z",
  updatedAt: "2026-07-10T12:00:00.000Z",
};

function dialog(value: TodoDTO) {
  return (
    <TodoDetailDialog
      isSubmitting={false}
      onClose={() => undefined}
      onSave={() => undefined}
      open
      t={getDictionary("en").todoPage}
      todo={value}
    />
  );
}

test("keeps the typed text when a failed tick puts the status back", () => {
  const view = render(dialog(todo));
  const status = screen.getByRole("combobox", { name: "Status" });
  const description = screen.getByDisplayValue("Old text");
  expect(status).toHaveTextContent("Completed");

  fireEvent.change(description, { target: { value: "My typed text" } });
  view.rerender(dialog({ ...todo, status: "Pending" }));

  expect(description).toHaveValue("My typed text");
  expect(status).toHaveTextContent("Pending");
});
