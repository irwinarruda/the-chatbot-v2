import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { TodoDetailDialog } from "~/modules/todos/client/components/TodoDetailDialog";
import type { TodoDTO } from "~/modules/todos/contracts/http/todo";

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

const t = getDictionary("en").todoPage;
const todo: TodoDTO = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Quarterly tax payment",
  description: "Old text",
  status: "Completed",
  createdAt: "2026-07-10T12:00:00.000Z",
  updatedAt: "2026-07-10T12:00:00.000Z",
};

function dialog(value?: TodoDTO, hasLoadError = false) {
  return (
    <TodoDetailDialog
      hasLoadError={hasLoadError}
      isSubmitting={false}
      onClose={() => undefined}
      onSave={() => undefined}
      open
      t={t}
      todo={value}
    />
  );
}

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

test("says the todo failed to load instead of loading forever", () => {
  const view = render(dialog());
  expect(screen.getByText(t.loading)).toBeInTheDocument();
  view.rerender(dialog(undefined, true));
  expect(screen.getByText(t.errorLoading)).toBeInTheDocument();
  expect(screen.queryByText(t.loading)).not.toBeInTheDocument();
});
