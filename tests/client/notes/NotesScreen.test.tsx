import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MouseEvent, ReactNode } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { container } from "~/client/shared/container";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { NotesScreen } from "~/modules/notes/client/screens/NotesScreen";
import type { NoteDTO } from "~/modules/notes/contracts/http/note";
import { createDeferred } from "~/tests/support/create-deferred";

const navigateMock = vi.fn();
const routerMock = vi.hoisted(() => ({
  latestLocation: { pathname: "/notes" },
}));
const lisbonTrip = {
  id: "2d43dd2f-c399-4013-bb04-ad958ab8cd86",
  name: "Lisbon trip",
  excerpt: "# Lisbon trip\n\nBook the **train**",
  createdAt: "2026-07-21T12:00:00.000Z",
  updatedAt: "2026-07-21T12:00:00.000Z",
};

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    onClick,
    to,
  }: {
    children: ReactNode;
    onClick?: (event: MouseEvent) => void;
    to: string;
  }) => (
    <a
      href={to}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
    >
      {children}
    </a>
  ),
  Outlet: () => null,
  useNavigate: () => navigateMock,
  useRouter: () => routerMock,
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
    routerMock.latestLocation.pathname = "/notes";
    vi.spyOn(container.get("INoteRepository"), "listNotes").mockResolvedValue(
      [],
    );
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

  test("gives the search box the focus when its Clear button goes away", async () => {
    render(<NotesScreen search={{ q: "trip" }} />);

    await userEvent.click(
      await screen.findByRole("button", { name: t.clearSearch }),
    );

    const box = screen.getByLabelText(t.searchPlaceholder);
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
  });

  test("does not return to the list when the user leaves it right after typing", async () => {
    render(<NotesScreen search={{}} />);
    await userEvent.type(screen.getByLabelText(t.searchPlaceholder), "trip");

    routerMock.latestLocation.pathname = `/notes/${lisbonTrip.id}`;
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(navigateMock).not.toHaveBeenCalled();
  });

  test("keeps the text just typed in the search when a new note opens", async () => {
    vi.spyOn(container.get("INoteRepository"), "createNote").mockResolvedValue({
      id: lisbonTrip.id,
      name: t.untitledNote,
      markdown: "",
      createdAt: lisbonTrip.createdAt,
      updatedAt: lisbonTrip.updatedAt,
    });
    render(<NotesScreen search={{}} />);
    await userEvent.type(screen.getByLabelText(t.searchPlaceholder), "trip");

    await userEvent.click(screen.getByRole("button", { name: t.createAction }));

    await waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith({
        to: "/notes/$noteId",
        params: { noteId: lisbonTrip.id },
        search: { q: "trip" },
      }),
    );
  });

  test.each([
    { before: undefined, typed: "trip" },
    { before: "trip", typed: undefined },
  ])(
    "opens a new note when the search changed from $before to $typed lands during the create",
    async ({ before, typed }) => {
      const created = createDeferred<NoteDTO>();
      vi.spyOn(container.get("INoteRepository"), "createNote").mockReturnValue(
        created.promise,
      );
      const { rerender } = render(<NotesScreen search={{ q: before }} />);
      const box = screen.getByLabelText(t.searchPlaceholder);
      await userEvent.clear(box);
      if (typed) await userEvent.type(box, typed);

      await userEvent.click(
        screen.getByRole("button", { name: t.createAction }),
      );
      await waitFor(() => expect(navigateMock).toHaveBeenCalledTimes(1));
      rerender(<NotesScreen search={{ q: typed }} />);
      created.resolve({
        id: lisbonTrip.id,
        name: t.untitledNote,
        markdown: "",
        createdAt: lisbonTrip.createdAt,
        updatedAt: lisbonTrip.updatedAt,
      });

      await waitFor(() =>
        expect(navigateMock).toHaveBeenLastCalledWith({
          to: "/notes/$noteId",
          params: { noteId: lisbonTrip.id },
          search: typed ? { q: typed } : {},
        }),
      );
    },
  );

  test("asks for the complete note as soon as its row is tapped", async () => {
    vi.spyOn(container.get("INoteRepository"), "listNotes").mockResolvedValue([
      lisbonTrip,
    ]);
    const getNote = vi
      .spyOn(container.get("INoteRepository"), "getNote")
      .mockReturnValue(new Promise(() => {}));
    render(<NotesScreen search={{}} />);

    expect(await screen.findByText("Book the train")).toBeInTheDocument();
    await userEvent.click(screen.getByText("Lisbon trip"));

    expect(getNote).toHaveBeenCalledExactlyOnceWith(lisbonTrip.id);
  });

  test("keeps no copy of a note that opens in another tab", async () => {
    vi.spyOn(container.get("INoteRepository"), "listNotes").mockResolvedValue([
      lisbonTrip,
    ]);
    const getNote = vi
      .spyOn(container.get("INoteRepository"), "getNote")
      .mockReturnValue(new Promise(() => {}));
    render(<NotesScreen search={{}} />);
    const row = await screen.findByText("Lisbon trip");

    const user = userEvent.setup();
    await user.keyboard("{Control>}");
    await user.click(row);
    await user.keyboard("{/Control}");

    expect(getNote).not.toHaveBeenCalled();
  });
});
