import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { TodoDetailDialog } from "~/client/modules/todos/components/TodoDetailDialog";
import { getDictionary } from "~/client/shared/i18n/dictionary";

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

const t = getDictionary("en").todoPage;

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

test("says the todo failed to load instead of loading forever", () => {
  const props = {
    isSubmitting: false,
    onClose: vi.fn(),
    onSave: vi.fn(),
    open: true,
    t,
  };
  const { rerender } = render(<TodoDetailDialog {...props} />);
  expect(screen.getByText(t.loading)).toBeInTheDocument();
  rerender(<TodoDetailDialog {...props} hasLoadError />);
  expect(screen.getByText(t.errorLoading)).toBeInTheDocument();
  expect(screen.queryByText(t.loading)).not.toBeInTheDocument();
});
