import { describe, expect, test } from "vitest";
import { updateNote } from "~/modules/notes/contracts/tools/update-note";

const noteId = "d8749e8c-57a9-4b9c-b6f7-392238f63312";

describe("update_note tool input", () => {
  test("accepts a rename or a new body", () => {
    expect(
      updateNote.inputSchema.parse({ note_id: noteId, name: " Ideias " }),
    ).toEqual({ note_id: noteId, name: "Ideias" });
    expect(
      updateNote.inputSchema.parse({ note_id: noteId, markdown: "# Novo" }),
    ).toEqual({ note_id: noteId, markdown: "# Novo" });
  });

  test("rejects an update without a name or a body", () => {
    expect(() => updateNote.inputSchema.parse({ note_id: noteId })).toThrow(
      "Send name, markdown or both",
    );
  });
});
