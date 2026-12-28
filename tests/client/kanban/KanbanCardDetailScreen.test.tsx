import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import { KanbanCardDetailDialog } from "~/modules/kanban/client/components/KanbanCardDetailDialog";
import { KanbanCardDetailScreen } from "~/modules/kanban/client/screens/KanbanCardDetailScreen";
import { createDeferred } from "~/tests/support/create-deferred";

const navigateMock = vi.hoisted(() => vi.fn());

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigateMock,
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

const t = getDictionary("en").kanbanPage;
const initialState = useApp.getState();
const timestamps = {
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
};

beforeEach(() => {
  navigateMock.mockReset();
  useApp.setState({
    kanbanBoard: {
      id: "board",
      name: "Kanban",
      columns: [{ id: "todo", name: "To Do", position: 0, ...timestamps }],
      tags: [],
      cards: [
        {
          id: "card",
          columnId: "todo",
          title: "Kept title",
          description: "Kept text",
          position: 0,
          tagIds: [],
          ...timestamps,
        },
      ],
      ...timestamps,
    },
  });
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

test("waits for the fresh board before a card can be edited", () => {
  useApp.setState({ isKanbanBootstrapping: true, isKanbanStale: true });
  render(<KanbanCardDetailScreen cardId="card" search={{}} />);
  expect(screen.getByText(t.loading)).toBeInTheDocument();
  expect(screen.queryByLabelText(t.cardTitleLabel)).not.toBeInTheDocument();
});

test("does not pull the user back to the board when a save ends after they left", async () => {
  const user = userEvent.setup();
  const saved = createDeferred<undefined>();
  const updateKanbanCard = vi.fn(async () => {
    await saved.promise;
    return useApp.getState().kanbanCards[0];
  });
  useApp.setState({ updateKanbanCard });
  const { unmount } = render(
    <KanbanCardDetailScreen cardId="card" search={{}} />,
  );
  await user.type(screen.getByLabelText(t.cardTitleLabel), "!");
  await user.keyboard("{Escape}");
  expect(updateKanbanCard).toHaveBeenCalledOnce();
  unmount();
  saved.resolve(undefined);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(navigateMock).not.toHaveBeenCalled();
});

test("fetches the board again before a card kept from a failed refresh can be edited", async () => {
  const bootstrapKanban = vi.fn(async () => {
    useApp.setState({ isKanbanStale: false });
  });
  useApp.setState({ isKanbanStale: true, bootstrapKanban });
  render(<KanbanCardDetailScreen cardId="card" search={{}} />);
  expect(await screen.findByLabelText(t.cardTitleLabel)).toBeInTheDocument();
  expect(bootstrapKanban).toHaveBeenCalledOnce();
});

test("says the board failed to load, not that the card is gone, when the fetch fails", async () => {
  useApp.setState({ isKanbanStale: true, bootstrapKanban: vi.fn() });
  render(<KanbanCardDetailScreen cardId="card" search={{}} />);
  expect(await screen.findByText(t.errorLoading)).toBeInTheDocument();
  expect(screen.queryByText(t.cardNotFound)).not.toBeInTheDocument();
});

describe("a due date whose year has five digits", () => {
  function typeDueDate(value: string) {
    const input = screen.getByLabelText(t.cardDueDateLabel);
    fireEvent.change(input, { target: { value } });
    return input;
  }

  test("is explained and left out of what the card saves", async () => {
    const user = userEvent.setup();
    const updateKanbanCard = vi.fn(
      async () => useApp.getState().kanbanCards[0],
    );
    useApp.setState({ updateKanbanCard });
    render(<KanbanCardDetailScreen cardId="card" search={{}} />);

    const input = typeDueDate("12026-03-01");
    expect(input).toBeInvalid();
    expect(input).not.toHaveAttribute("max");
    expect(input).toHaveAccessibleDescription(t.cardDueDateInvalid);
    expect(screen.queryByText(t.cardSaved)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(t.cardTitleLabel), "!");
    await waitFor(() => expect(updateKanbanCard).toHaveBeenCalledOnce());
    expect(updateKanbanCard).toHaveBeenCalledWith("card", {
      title: "Kept title!",
    });

    expect(typeDueDate("2026-03-01")).toBeValid();
    expect(screen.queryByText(t.cardDueDateInvalid)).not.toBeInTheDocument();
    await waitFor(() => expect(updateKanbanCard).toHaveBeenCalledTimes(2));
    expect(updateKanbanCard).toHaveBeenLastCalledWith("card", {
      dueDate: "2026-03-01",
    });
  });

  test("asks before the card closes without it", async () => {
    const user = userEvent.setup();
    render(<KanbanCardDetailScreen cardId="card" search={{}} />);
    typeDueDate("12026-03-01");
    await user.keyboard("{Escape}");
    expect(await screen.findByText(t.discardChangesTitle)).toBeInTheDocument();
    expect(navigateMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: t.discardAction }));
    expect(navigateMock).toHaveBeenCalledOnce();
  });

  test("keeps a new card from being created, and asks before dropping it", async () => {
    const user = userEvent.setup();
    const { kanbanColumns } = useApp.getState();
    const onClose = vi.fn();
    render(
      <KanbanCardDetailDialog
        columns={kanbanColumns}
        isSubmitting={false}
        mode="create"
        onClose={onClose}
        onCreateTag={vi.fn()}
        open
        t={t}
        tags={[]}
      />,
    );
    typeDueDate("12026-03-01");
    await user.keyboard("{Escape}");
    await user.click(
      await screen.findByRole("button", { name: t.keepEditingAction }),
    );
    expect(onClose).not.toHaveBeenCalled();
    typeDueDate("");

    await user.type(screen.getByLabelText(t.cardTitleLabel), "Renew passport");
    const create = screen.getByRole("button", { name: t.cardCreateAction });
    expect(create).toBeEnabled();
    typeDueDate("12026-03-01");
    expect(create).toBeDisabled();
    typeDueDate("");
    expect(create).toBeEnabled();
  });
});
