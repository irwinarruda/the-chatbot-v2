import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { forwardRef, useImperativeHandle, useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { NoteDetailScreen } from "~/modules/notes/client/screens/NoteDetailScreen";
import type {
  NoteDTO,
  NoteSummaryResponseDTO,
} from "~/modules/notes/contracts/http/note";
import { createDeferred } from "~/tests/support/create-deferred";

const { appState, note, useBlocker } = vi.hoisted(() => {
  const note = {
    id: "2d43dd2f-c399-4013-bb04-ad958ab8cd86",
    name: "Working note",
    markdown: "Saved text",
    createdAt: "2026-07-21T12:00:00.000Z",
    updatedAt: "2026-07-21T12:00:00.000Z",
  };
  return {
    useBlocker: vi.fn<(options: { shouldBlockFn: () => boolean }) => void>(),
    note,
    appState: {
      notes: [] as NoteSummaryResponseDTO[],
      selectedNote: note as NoteDTO | undefined,
      isNoteSubmitting: false,
      isNoteRefining: false,
      loadNote: vi.fn(async () => note),
      updateNote: vi.fn(),
      deleteNote: vi.fn(),
      refineNote: vi.fn(),
    },
  };
});

vi.mock("@tanstack/react-router", () => ({
  ClientOnly: ({ children }: { children: React.ReactNode }) => children,
  Link: forwardRef<HTMLAnchorElement, React.ComponentProps<"a">>(
    function MockLink(props, ref) {
      return <a {...props} href="/notes" ref={ref} />;
    },
  ),
  useBlocker,
  useNavigate: () => vi.fn(),
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

vi.mock("~/client/shared/stores/app", () => ({
  useApp: (selector: (state: typeof appState) => unknown) => selector(appState),
}));

vi.mock(
  "~/modules/notes/client/screens/NoteDetailScreen/MarkdownNoteEditor.client",
  () => ({
    MarkdownNoteEditor: forwardRef<
      { setMarkdown: (markdown: string) => void },
      {
        initialMarkdown: string;
        label: string;
        onChange: (markdown: string) => void;
      }
    >(function MockMarkdownNoteEditor(
      { initialMarkdown, label, onChange },
      ref,
    ) {
      const [markdown, setMarkdown] = useState(initialMarkdown);
      useImperativeHandle(ref, () => ({ setMarkdown }));
      return (
        <textarea
          aria-label={label}
          onChange={(event) => {
            setMarkdown(event.target.value);
            onChange(event.target.value);
          }}
          value={markdown}
        />
      );
    }),
  }),
);

describe("NoteDetailScreen", () => {
  beforeEach(() => {
    appState.notes = [];
    appState.selectedNote = note;
    appState.isNoteSubmitting = false;
    appState.updateNote.mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  test.each([true, false])(
    "discard confirmation %s controls navigation correctly",
    (confirmed) => {
      vi.spyOn(window, "confirm").mockReturnValue(confirmed);
      render(<NoteDetailScreen noteId={note.id} search={{}} />);
      const options = useBlocker.mock.calls.at(-1)?.[0];
      expect(options?.shouldBlockFn()).toBe(!confirmed);
    },
  );
  test("keeps the current draft when previewing and returning to edit", async () => {
    const user = userEvent.setup();
    render(<NoteDetailScreen noteId={note.id} search={{}} />);
    const editor = await screen.findByRole("textbox", {
      name: "Markdown note editor",
    });

    await user.clear(editor);
    await user.type(editor, "# Current draft");
    await user.click(screen.getByRole("button", { name: "Preview" }));

    expect(
      screen.getByRole("heading", { name: "Current draft" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(editor).toHaveValue("# Current draft");
  });
  test("preserves edits made while a save is pending", async () => {
    const user = userEvent.setup();
    const saved = createDeferred<typeof note>();
    appState.updateNote.mockReturnValueOnce(saved.promise);
    const { rerender } = render(
      <NoteDetailScreen noteId={note.id} search={{}} />,
    );
    const editor = await screen.findByRole("textbox", {
      name: "Markdown note editor",
    });
    const name = screen.getByRole("textbox", { name: "Note name" });
    await user.clear(editor);
    await user.type(editor, "Submitted text");
    await user.clear(name);
    await user.type(name, "Submitted name  ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(appState.updateNote).toHaveBeenCalledWith(note.id, {
      name: "Submitted name",
      markdown: "Submitted text",
    });
    await user.type(editor, " with newer edits");
    await user.clear(name);
    await user.type(name, "Newer name");
    const savedNote = {
      ...note,
      name: "Submitted name",
      markdown: "Submitted text",
      updatedAt: "2026-07-21T12:01:00.000Z",
    };
    await act(async () => {
      appState.selectedNote = savedNote;
      saved.resolve(savedNote);
      await saved.promise;
    });
    rerender(<NoteDetailScreen noteId={note.id} search={{}} />);
    expect(editor).toHaveValue("Submitted text with newer edits");
    expect(name).toHaveValue("Newer name");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
  test("shows the name and the excerpt at once and edits only the complete note", async () => {
    const { markdown: _markdown, ...summary } = note;
    appState.notes = [{ ...summary, excerpt: "Saved" }];
    appState.selectedNote = undefined;
    const { rerender } = render(
      <NoteDetailScreen noteId={note.id} search={{}} />,
    );

    const name = screen.getByRole("textbox", { name: "Note name" });
    expect(name).toHaveValue("Working note");
    expect(name).toHaveAttribute("readonly");
    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Markdown note editor" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();

    appState.selectedNote = note;
    rerender(<NoteDetailScreen noteId={note.id} search={{}} />);

    expect(
      await screen.findByRole("textbox", { name: "Markdown note editor" }),
    ).toHaveValue("Saved text");
    expect(name).not.toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
  test("shows the stored text when an earlier save finishes after the note is reopened", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <NoteDetailScreen noteId={note.id} search={{}} />,
    );
    const editor = await screen.findByRole("textbox", {
      name: "Markdown note editor",
    });
    expect(editor).toHaveValue("Saved text");

    appState.selectedNote = { ...note, markdown: "Text from the late save" };
    rerender(<NoteDetailScreen noteId={note.id} search={{}} />);

    expect(editor).toHaveValue("Text from the late save");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await user.type(editor, "!");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
