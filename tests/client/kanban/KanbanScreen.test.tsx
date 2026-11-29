import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { KanbanCardDetailDialog } from "~/client/modules/kanban/components/KanbanCardDetailDialog";
import { KanbanScreen } from "~/client/modules/kanban/screens/KanbanScreen";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type {
  KanbanBoardResponseDTO,
  KanbanTagResponseDTO,
} from "~/contracts/http/kanban/kanban";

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
    await user.type(screen.getByLabelText(t.tagNameLabel), "Priority");
    await user.click(screen.getByRole("button", { name: t.tagCreateAction }));

    expect(titleInput).toHaveValue("Draft architecture RFC");
    expect(descriptionInput).toHaveValue("## Goals");
    expect(
      screen.getByRole("button", {
        name: t.removeTagAction.replace("{name}", "Priority"),
      }),
    ).toBeInTheDocument();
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
});

describe("KanbanCardDetailDialog", () => {
  test("renders Markdown description in read mode, edits fields, and moves card across columns", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const onSave = vi.fn();

    render(
      <KanbanCardDetailDialog
        card={board.cards[0]}
        columns={board.columns}
        isSubmitting={false}
        mode="edit"
        onClose={vi.fn()}
        onCreateTag={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn()}
        onSave={onSave}
        open
        t={t}
        tags={board.tags}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Steps" }),
    ).toBeInTheDocument();
    expect(screen.getByText("wire").tagName).toBe("STRONG");

    await user.click(screen.getByLabelText(t.cardColumnLabel));
    await user.click(
      await screen.findByRole("option", { name: "In Progress" }),
    );

    await user.click(
      screen.getByRole("button", { name: t.cardEditDescription }),
    );
    const descriptionInput = screen.getByLabelText(t.cardDescriptionLabel);
    await user.type(descriptionInput, "\n- Send receipt");
    await user.click(screen.getByRole("button", { name: t.cardSaveAction }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Prepare invoice packet",
        description: expect.stringContaining("- Send receipt"),
        columnId: board.columns[1].id,
        tagIds: ["44444444-4444-4444-8444-444444444444"],
      }),
    );
  });

  test("asks before discarding unsaved edits on close and closes immediately when clean", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const onClose = vi.fn();

    const { rerender } = render(
      <KanbanCardDetailDialog
        card={board.cards[0]}
        columns={board.columns}
        isSubmitting={false}
        mode="edit"
        onClose={onClose}
        onCreateTag={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn()}
        onSave={vi.fn()}
        open
        t={t}
        tags={board.tags}
      />,
    );

    await user.click(screen.getByRole("button", { name: t.cancelAction }));
    expect(onClose).toHaveBeenCalledTimes(1);

    onClose.mockReset();
    rerender(
      <KanbanCardDetailDialog
        card={board.cards[0]}
        columns={board.columns}
        isSubmitting={false}
        mode="edit"
        onClose={onClose}
        onCreateTag={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn()}
        onSave={vi.fn()}
        open
        t={t}
        tags={board.tags}
      />,
    );

    await user.type(screen.getByLabelText(t.cardTitleLabel), " updated");
    await user.click(screen.getByRole("button", { name: t.cancelAction }));

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText(t.discardChangesTitle)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: t.keepEditingAction }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText(t.cardTitleLabel)).toHaveValue(
      "Prepare invoice packet updated",
    );

    await user.click(screen.getByRole("button", { name: t.cancelAction }));
    await user.click(screen.getByRole("button", { name: t.discardAction }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("toggles GFM checklist items in read mode and enters edit mode when clicking the description area", async () => {
    const user = userEvent.setup();
    const board = makeBoard();
    const checklistCard = {
      ...board.cards[0],
      description: "- [ ] First task\n- [x] Done task",
    };
    const onSave = vi.fn();

    render(
      <KanbanCardDetailDialog
        card={checklistCard}
        columns={board.columns}
        isSubmitting={false}
        mode="edit"
        onClose={vi.fn()}
        onCreateTag={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn()}
        onSave={onSave}
        open
        t={t}
        tags={board.tags}
      />,
    );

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

    await user.click(screen.getByRole("button", { name: t.cardSaveAction }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        description: "- [x] First task\n- [x] Done task",
      }),
    );
  });
});
