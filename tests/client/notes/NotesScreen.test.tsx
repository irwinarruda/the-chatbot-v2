import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { apiNoteRepository } from "~/client/modules/notes/app/repositories/ApiNoteRepository";
import { NotesScreen } from "~/client/modules/notes/screens/NotesScreen";
import { getDictionary } from "~/client/shared/i18n/dictionary";

const navigateMock = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    onClick,
    to,
  }: {
    children: ReactNode;
    onClick?: () => void;
    to: string;
  }) => (
    <a
      href={to}
      onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }}
    >
      {children}
    </a>
  ),
  Outlet: () => null,
  useNavigate: () => navigateMock,
  useRouterState: () => "/notes",
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/components/terminal/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

const t = getDictionary("en").notesPage;

describe("NotesScreen", () => {
  beforeEach(() => {
    navigateMock.mockReset();
    vi.spyOn(apiNoteRepository, "listNotes").mockResolvedValue([]);
  });

  test("keeps every typed letter while the navigation is pending and searches once", async () => {
    render(<NotesScreen search={{}} />);
    const box = screen.getByLabelText(t.searchPlaceholder);

    await userEvent.type(box, "note 12");

    expect(box).toHaveValue("note 12");
    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    expect(navigateMock).toHaveBeenCalledExactlyOnceWith({
      replace: true,
      search: { q: "note 12" },
      to: "/notes",
    });
    expect(box).toHaveValue("note 12");
  });

  test("follows the URL when the search is cleared from outside", () => {
    const { rerender } = render(<NotesScreen search={{ q: "trip" }} />);
    const box = screen.getByLabelText(t.searchPlaceholder);
    expect(box).toHaveValue("trip");

    rerender(<NotesScreen search={{}} />);

    expect(box).toHaveValue("");
    expect(navigateMock).not.toHaveBeenCalled();
  });

  test("asks for the complete note as soon as its row is tapped", async () => {
    const id = "2d43dd2f-c399-4013-bb04-ad958ab8cd86";
    vi.spyOn(apiNoteRepository, "listNotes").mockResolvedValue([
      {
        id,
        name: "Lisbon trip",
        excerpt: "# Lisbon trip\n\nBook the **train**",
        createdAt: "2026-07-21T12:00:00.000Z",
        updatedAt: "2026-07-21T12:00:00.000Z",
      },
    ]);
    const getNote = vi
      .spyOn(apiNoteRepository, "getNote")
      .mockReturnValue(new Promise(() => {}));
    render(<NotesScreen search={{}} />);

    expect(await screen.findByText("Book the train")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Lisbon trip"));

    expect(getNote).toHaveBeenCalledExactlyOnceWith(id);
  });
});
