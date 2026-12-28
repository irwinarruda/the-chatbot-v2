import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import {
  KanbanCardDetailDialog,
  type KanbanCardFormValues,
} from "~/modules/kanban/client/components/KanbanCardDetailDialog";
import { KanbanScreen } from "~/modules/kanban/client/screens/KanbanScreen";
import type {
  KanbanBoardResponseDTO,
  KanbanTagResponseDTO,
} from "~/modules/kanban/contracts/http/kanban";
import { createDeferred } from "~/tests/support/create-deferred";

const navigateMock = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  Outlet: () => null,
  useNavigate: () => navigateMock,
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/components/terminal/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const t = getDictionary("en").kanbanPage;
const initialState = useApp.getState();

function localIsoOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}T12:00:00.000Z`;
}

function makeBoard(): KanbanBoardResponseDTO {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Kanban",
    columns: [
      {
        id: "22222222-2222-4222-8222-222222222222",
        name: "To Do",
        position: 0,
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
      {
        id: "33333333-3333-4333-8333-333333333333",
        name: "In Progress",
        position: 1,
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
    ],
    tags: [
      {
        id: "44444444-4444-4444-8444-444444444444",
        name: "Work",
        color: "blue",
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
      {
        id: "55555555-5555-4555-8555-555555555555",
        name: "Health",
        color: "green",
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
    ],
    cards: [
      {
        id: "66666666-6666-4666-8666-666666666666",
        columnId: "22222222-2222-4222-8222-222222222222",
        title: "Prepare invoice packet",
        description: "## Steps\n\n- Confirm **wire** details",
        dueDate: localIsoOffset(-1),
        position: 0,
        tagIds: ["44444444-4444-4444-8444-444444444444"],
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
      {
        id: "77777777-7777-4777-8777-777777777777",
        columnId: "33333333-3333-4333-8333-333333333333",
        title: "Book dentist appointment",
        description: "Ask for Tuesday morning",
        dueDate: localIsoOffset(0),
        position: 0,
        tagIds: ["55555555-5555-4555-8555-555555555555"],
        createdAt: "2026-11-01T12:00:00.000Z",
        updatedAt: "2026-11-01T12:00:00.000Z",
      },
    ],
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-11-01T12:00:00.000Z",
  };
}

beforeEach(() => {
  navigateMock.mockReset();
  useApp.setState(initialState, true);
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query === "(min-width: 48rem)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  useApp.setState(initialState, true);
});

describe("KanbanScreen", () => {
  test("renders columns, cards, colored tags, and explicit due urgency badges", () => {
    const board = makeBoard();
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    render(<KanbanScreen search={{}} />);

    expect(screen.getByText("To Do")).toBeInTheDocument();
    expect(screen.getByText("In Progress")).toBeInTheDocument();
    expect(screen.getByText("Prepare invoice packet")).toBeInTheDocument();
    expect(screen.getByText("Book dentist appointment")).toBeInTheDocument();
    expect(screen.getByText(t.dueToday)).toBeInTheDocument();
    expect(screen.getByText(/Overdue/)).toBeInTheDocument();
  });

  test("filters cards by title, description text, and selected tag chips with replace navigation", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    const { rerender } = render(<KanbanScreen search={{}} />);

    const searchInput = screen.getByPlaceholderText(t.searchPlaceholder);
    await user.type(searchInput, "wire");
    expect(screen.getByText("Prepare invoice packet")).toBeInTheDocument();
    expect(
      screen.queryByText("Book dentist appointment"),
    ).not.toBeInTheDocument();

    await user.clear(searchInput);
    const tagBar = screen.getByRole("group", { name: t.filterTagsLabel });
    await user.click(within(tagBar).getByRole("button", { name: "Health" }));
    expect(navigateMock).toHaveBeenCalledWith({
      replace: true,
      to: "/kanban",
      search: {
        q: undefined,
        tags: ["55555555-5555-4555-8555-555555555555"],
        due: undefined,
      },
    });

    rerender(
      <KanbanScreen
        search={{ tags: ["55555555-5555-4555-8555-555555555555"] }}
      />,
    );
    expect(
      screen.queryByText("Prepare invoice packet"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Book dentist appointment")).toBeInTheDocument();
  });

  test("ignores deleted tag ids left in the URL instead of hiding every card", () => {
    const board = makeBoard();
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    render(
      <KanbanScreen
        search={{ tags: ["99999999-9999-4999-8999-999999999999"] }}
      />,
    );

    expect(screen.getByText("Prepare invoice packet")).toBeInTheDocument();
    expect(screen.getByText("Book dentist appointment")).toBeInTheDocument();
  });

  test("preserves live typed search text when an earlier URL navigation settles", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    const { rerender } = render(<KanbanScreen search={{}} />);
    const searchInput = screen.getByPlaceholderText(t.searchPlaceholder);
    await user.type(searchInput, "inv");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        replace: true,
        search: expect.objectContaining({ q: "inv" }),
      }),
    );

    await user.type(searchInput, "oice");
    rerender(<KanbanScreen search={{ q: "inv" }} />);
    expect(searchInput).toHaveValue("invoice");
  });

  test("shows typed search text before the cards are filtered and carries it into a card opened meanwhile", async () => {
    const board = makeBoard();
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    render(<KanbanScreen search={{}} />);
    const searchInput = screen.getByPlaceholderText(t.searchPlaceholder);
    act(() => {
      fireEvent.change(searchInput, { target: { value: "wire" } });
      expect(searchInput).toHaveValue("wire");
      const unmatchedCard = screen.getByRole("button", {
        name: "Book dentist appointment",
      });
      fireEvent.click(unmatchedCard);
    });
    expect(
      screen.queryByText("Book dentist appointment"),
    ).not.toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 300));
    });

    expect(navigateMock).toHaveBeenCalledTimes(1);
    expect(navigateMock).toHaveBeenCalledWith({
      params: { cardId: board.cards[1].id },
      search: { q: "wire", tags: undefined, due: undefined },
      to: "/kanban/$cardId",
    });
  });

  test("supports creating cards inline inside a column and adding new columns", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const createKanbanCard = vi.fn().mockResolvedValue(board.cards[0]);
    const createKanbanColumn = vi.fn().mockResolvedValue(board.columns[0]);
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
      createKanbanCard,
      createKanbanColumn,
    });

    render(<KanbanScreen search={{}} />);

    const todoColumn = screen.getByRole("region", { name: "To Do" });
    await user.click(
      within(todoColumn).getByRole("button", { name: t.addCardInline }),
    );
    await user.type(
      within(todoColumn).getByPlaceholderText(t.addCardTitlePlaceholder),
      "Follow up with designer{Enter}",
    );
    expect(createKanbanCard).toHaveBeenCalledWith({
      columnId: board.columns[0].id,
      title: "Follow up with designer",
      placement: "bottom",
    });

    const addColumnButtons = screen.getAllByRole("button", {
      name: t.addColumnAction,
    });
    await user.click(addColumnButtons[addColumnButtons.length - 1]);
    await user.type(
      screen.getByPlaceholderText(t.addColumnPlaceholder),
      "Waiting{Enter}",
    );
    expect(createKanbanColumn).toHaveBeenCalledWith("Waiting");
  });

  test("brings the whole inline composer into view when it opens, as its title grows and after each card it adds", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const scrollIntoView = vi.mocked(Element.prototype.scrollIntoView);
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
      createKanbanCard: vi.fn().mockResolvedValue(board.cards[0]),
    });

    render(<KanbanScreen search={{}} />);

    const todoColumn = screen.getByRole("region", { name: "To Do" });
    await user.click(
      within(todoColumn).getByRole("button", { name: t.addCardInline }),
    );
    const confirmButton = within(todoColumn).getByRole("button", {
      name: t.addCardConfirm,
    });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" });
    expect(scrollIntoView.mock.contexts[0]).toContainElement(confirmButton);

    scrollIntoView.mockClear();
    await user.type(
      within(todoColumn).getByPlaceholderText(t.addCardTitlePlaceholder),
      "Follow up with designer",
    );
    expect(scrollIntoView).toHaveBeenCalled();
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(confirmButton);

    scrollIntoView.mockClear();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(confirmButton);
  });

  test("preserves typed title and description in the new card dialog after creating a tag inline", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const newTag: KanbanTagResponseDTO = {
      id: "88888888-8888-4888-8888-888888888888",
      name: "Priority",
      color: "red",
      createdAt: "2026-11-01T12:00:00.000Z",
      updatedAt: "2026-11-01T12:00:00.000Z",
    };
    const createKanbanTag = vi.fn(async () => {
      useApp.setState((state) => ({
        kanbanBoard: state.kanbanBoard
          ? {
              ...state.kanbanBoard,
              tags: [...state.kanbanBoard.tags, newTag],
            }
          : state.kanbanBoard,
      }));
      return newTag;
    });
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
      createKanbanTag,
    });

    render(<KanbanScreen search={{}} />);

    await user.click(screen.getByRole("button", { name: t.newCardAction }));
    const titleInput = screen.getByLabelText(t.cardTitleLabel);
    const descriptionInput = screen.getByLabelText(t.cardDescriptionLabel);
    await user.type(titleInput, "Draft architecture RFC");
    await user.type(descriptionInput, "## Goals");

    await user.click(screen.getByRole("button", { name: t.cardAddTag }));
    await user.type(screen.getByLabelText(t.tagSearchPlaceholder), "Priority");
    await user.click(
      screen.getByRole("button", {
        name: t.tagCreateNamed.replace("{name}", "Priority"),
      }),
    );

    expect(titleInput).toHaveValue("Draft architecture RFC");
    expect(descriptionInput).toHaveValue("## Goals");
    expect(
      screen.getByRole("button", {
        name: t.removeTagAction.replace("{name}", "Priority"),
      }),
    ).toBeInTheDocument();
  });

  test("deletes a column only from a board that is up to date", async () => {
    const user = userEvent.setup();
    useApp.setState({
      kanbanBoard: makeBoard(),
      isKanbanStale: true,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
    });
    render(<KanbanScreen search={{}} />);

    await user.click(
      screen.getByRole("button", { name: `${t.columnActions}: To Do` }),
    );
    await user.click(
      await screen.findByRole("menuitem", { name: t.deleteColumn }),
    );
    const confirm = await screen.findByRole("button", { name: t.deleteColumn });
    expect(confirm).toBeDisabled();
    expect(screen.getByRole("button", { name: t.cancelAction })).toBeEnabled();
    act(() => useApp.setState({ isKanbanStale: false }));
    expect(confirm).toBeEnabled();
  });

  test("waits for the fresh board before a column can be moved or a tag edited", async () => {
    const user = userEvent.setup();
    useApp.setState({
      kanbanBoard: makeBoard(),
      isKanbanStale: true,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
    });
    render(<KanbanScreen search={{}} />);
    const dragHandle = screen.getByRole("button", {
      name: t.dragColumnLabel.replace("{name}", "To Do"),
    });
    expect(dragHandle).toHaveAttribute("aria-disabled", "true");
    await user.click(
      screen.getByRole("button", { name: `${t.columnActions}: To Do` }),
    );
    expect(
      await screen.findByRole("menuitem", { name: t.moveColumnRight }),
    ).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: t.manageTagsAction }));
    const editTag = await screen.findByRole("button", {
      name: `${t.tagEditAction}: Work`,
    });
    expect(editTag).toBeDisabled();
    act(() => useApp.setState({ isKanbanStale: false }));
    expect(editTag).toBeEnabled();
    expect(dragHandle).toHaveAttribute("aria-disabled", "false");
  });

  test("keeps columns visible with a clear banner when filters match zero cards and explains multi-tag AND matching", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    useApp.setState({
      kanbanBoard: board,
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    const { rerender } = render(<KanbanScreen search={{}} />);

    const searchInput = screen.getByPlaceholderText(t.searchPlaceholder);
    await user.type(searchInput, "nonexistent-card");

    expect(screen.getByText(t.emptyFilterTitle)).toBeInTheDocument();
    expect(screen.getByText("To Do")).toBeInTheDocument();
    expect(screen.getByText("In Progress")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t.clearSearch }));
    expect(screen.queryByText(t.emptyFilterTitle)).not.toBeInTheDocument();

    rerender(
      <KanbanScreen
        search={{
          tags: [board.tags[0].id, board.tags[1].id],
        }}
      />,
    );
    expect(screen.getByText(t.matchingAllTags)).toBeInTheDocument();
  });

  test("asks before discarding a typed draft in the new card dialog", async () => {
    const user = userEvent.setup();
    useApp.setState({
      kanbanBoard: makeBoard(),
      bootstrapKanban: vi.fn().mockResolvedValue(undefined),
      resetKanban: vi.fn(),
    });

    render(<KanbanScreen search={{}} />);

    await user.click(screen.getByRole("button", { name: t.newCardAction }));
    await user.type(screen.getByLabelText(t.cardTitleLabel), "Draft RFC");
    await user.click(screen.getByRole("button", { name: t.cancelAction }));

    expect(screen.getByText(t.discardChangesTitle)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: t.keepEditingAction }));
    expect(screen.getByLabelText(t.cardTitleLabel)).toHaveValue("Draft RFC");
  });
});

function renderEditDialog({
  card = makeBoard().cards[0],
  onClose = vi.fn(),
  onUpdate = vi.fn().mockResolvedValue(true),
}: {
  card?: KanbanBoardResponseDTO["cards"][number];
  onClose?: () => void;
  onUpdate?: (patch: Partial<KanbanCardFormValues>) => Promise<boolean>;
} = {}) {
  const board = makeBoard();
  return render(
    <KanbanCardDetailDialog
      card={card}
      columns={board.columns}
      isSubmitting={false}
      mode="edit"
      onClose={onClose}
      onCreateTag={vi.fn().mockResolvedValue(undefined)}
      onDelete={vi.fn()}
      onUpdate={onUpdate}
      open
      t={t}
      tags={board.tags}
    />,
  );
}

function savedFields(onUpdate: ReturnType<typeof vi.fn>) {
  return Object.assign({}, ...onUpdate.mock.calls.map(([patch]) => patch));
}

describe("KanbanCardDetailDialog", () => {
  test("renders Markdown in read mode and saves only the edited fields without a save button", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const onUpdate = vi.fn().mockResolvedValue(true);

    renderEditDialog({ onUpdate });

    expect(
      screen.getByRole("heading", { level: 2, name: "Steps" }),
    ).toBeInTheDocument();
    expect(screen.getByText("wire").tagName).toBe("STRONG");
    expect(screen.getByRole("status")).toHaveTextContent(t.cardSaved);
    expect(
      screen.queryByRole("button", { name: t.cancelAction }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText(t.cardColumnLabel));
    await user.click(
      await screen.findByRole("option", { name: "In Progress" }),
    );
    await user.click(
      screen.getByRole("button", { name: t.cardEditDescription }),
    );
    await user.type(
      screen.getByLabelText(t.cardDescriptionLabel),
      "\n- Send receipt",
    );
    expect(screen.getByRole("status")).toHaveTextContent(t.cardSaving);

    await waitFor(
      () =>
        expect(savedFields(onUpdate)).toEqual({
          columnId: board.columns[1].id,
          description: `${board.cards[0].description}\n- Send receipt`,
        }),
      { timeout: 3000 },
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(t.cardSaved),
    );
  });

  test("attaches a tag from the popover and saves it", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const onUpdate = vi.fn().mockResolvedValue(true);

    renderEditDialog({ onUpdate });

    await user.click(screen.getByRole("button", { name: t.cardAddTag }));
    await user.type(screen.getByLabelText(t.tagSearchPlaceholder), "hea");
    expect(
      screen.queryByRole("button", { name: "Work", pressed: true }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Health" }));

    expect(
      screen.getByRole("button", { name: "Health", pressed: true }),
    ).toBeInTheDocument();
    await waitFor(
      () =>
        expect(onUpdate).toHaveBeenCalledWith({
          tagIds: [board.tags[0].id, board.tags[1].id],
        }),
      { timeout: 3000 },
    );
  });

  test("creates a tag once when Enter is pressed again while it is being created", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const creation = createDeferred<KanbanTagResponseDTO | undefined>();
    const onCreateTag = vi.fn(() => creation.promise);

    render(
      <KanbanCardDetailDialog
        card={board.cards[0]}
        columns={board.columns}
        isSubmitting={false}
        mode="edit"
        onClose={vi.fn()}
        onCreateTag={onCreateTag}
        onDelete={vi.fn()}
        onUpdate={vi.fn().mockResolvedValue(true)}
        open
        t={t}
        tags={board.tags}
      />,
    );

    await user.click(screen.getByRole("button", { name: t.cardAddTag }));
    await user.type(
      screen.getByLabelText(t.tagSearchPlaceholder),
      "Priority{Enter}{Enter}{Enter}",
    );

    expect(onCreateTag).toHaveBeenCalledTimes(1);
    await act(async () => {
      creation.resolve(undefined);
      await creation.promise;
    });
  });

  test("closes at once when clean and saves a pending edit before closing", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onUpdate = vi.fn().mockResolvedValue(true);

    renderEditDialog({ onClose, onUpdate });

    await user.click(screen.getByRole("button", { name: t.closeAction }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onUpdate).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(t.cardTitleLabel), " updated");
    await user.click(screen.getByRole("button", { name: t.closeAction }));

    expect(onUpdate).toHaveBeenCalledWith({
      title: "Prepare invoice packet updated",
    });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(t.discardChangesTitle)).not.toBeInTheDocument();
  });

  test("keeps the previous title when the title is left blank", async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(true);

    renderEditDialog({ onUpdate });

    const titleInput = screen.getByLabelText(t.cardTitleLabel);
    await user.clear(titleInput);
    expect(screen.getByRole("status")).toHaveTextContent(t.cardSaved);
    await user.tab();

    expect(titleInput).toHaveValue("Prepare invoice packet");
    expect(onUpdate).not.toHaveBeenCalled();
  });

  test("saves a pending edit when the dialog goes away without being closed", async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(true);

    const { unmount } = renderEditDialog({ onUpdate });

    await user.type(screen.getByLabelText(t.cardTitleLabel), " v2");
    unmount();

    await waitFor(() =>
      expect(onUpdate).toHaveBeenCalledWith({
        title: "Prepare invoice packet v2",
      }),
    );
  });

  test("does not resend an edit after the dialog is gone when the save ahead of it is not accepted", async () => {
    const user = userEvent.setup();
    const pendingSave = createDeferred<boolean>();
    const onUpdate = vi.fn(() => pendingSave.promise);

    const { unmount } = renderEditDialog({ onUpdate });

    await user.type(screen.getByLabelText(t.cardTitleLabel), " v2");
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1), {
      timeout: 3000,
    });
    unmount();
    await act(async () => {
      pendingSave.resolve(false);
      await pendingSave.promise;
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  test("reports a failed save, retries it and asks before discarding on close", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onUpdate = vi.fn().mockResolvedValue(false);

    const { unmount } = renderEditDialog({ onClose, onUpdate });

    await user.type(screen.getByLabelText(t.cardTitleLabel), " updated");
    await waitFor(
      () =>
        expect(screen.getByRole("status")).toHaveTextContent(t.cardSaveFailed),
      { timeout: 3000 },
    );
    expect(onUpdate).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: t.cardSaveRetry }));
    expect(onUpdate).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: t.closeAction }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(t.discardChangesTitle)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t.keepEditingAction }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText(t.cardTitleLabel)).toHaveValue(
      "Prepare invoice packet updated",
    );

    await user.click(screen.getByRole("button", { name: t.closeAction }));
    await user.click(screen.getByRole("button", { name: t.discardAction }));
    expect(onClose).toHaveBeenCalledTimes(1);

    const callsBeforeUnmount = onUpdate.mock.calls.length;
    unmount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(onUpdate).toHaveBeenCalledTimes(callsBeforeUnmount);
  });

  test("toggles GFM checklist items in read mode, saves them and enters edit mode when clicking the description area", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const checklistCard = {
      ...board.cards[0],
      description: "- [ ] First task\n- [x] Done task",
    };
    const onUpdate = vi.fn().mockResolvedValue(true);

    renderEditDialog({ card: checklistCard, onUpdate });

    const checkboxes = screen.getAllByRole("checkbox");
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0]).not.toBeChecked();
    expect(checkboxes[1]).toBeChecked();

    await user.click(checkboxes[0]);
    expect(checkboxes[0]).toBeChecked();

    await user.click(
      screen.getByRole("button", { name: t.cardEditDescriptionArea }),
    );
    expect(screen.getByLabelText(t.cardDescriptionLabel)).toHaveValue(
      "- [x] First task\n- [x] Done task",
    );

    await waitFor(
      () =>
        expect(onUpdate).toHaveBeenCalledWith({
          description: "- [x] First task\n- [x] Done task",
        }),
      { timeout: 3000 },
    );
  });
});
