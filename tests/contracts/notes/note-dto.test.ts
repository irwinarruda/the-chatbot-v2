import { describe, expect, test } from "vitest";
import {
  CreateNoteRequestDTO,
  NotesResponseDTO,
  RefineNoteRequestDTO,
  SaveNoteRequestDTO,
} from "~/contracts/http/notes/note";
import {
  toNoteResponse,
  toNoteSummaryResponse,
} from "~/contracts/http/notes/note-mapper";
import { Note } from "~/domain/notes/note";

describe("Note contracts", () => {
  test("maps exact Markdown through the wire response", () => {
    const markdown = "# Saved\n\n[link](https://example.com)\n";
    const note = new Note({
      idUser: crypto.randomUUID(),
      name: "Reference",
      markdown,
    });
    const response = toNoteResponse(note);
    const wire = JSON.parse(JSON.stringify(response));

    expect(wire.markdown).toBe(markdown);
    expect(wire).toMatchObject({
      createdAt: response.createdAt,
      updatedAt: response.updatedAt,
    });
  });

  test("maps a listed note without its complete Markdown", () => {
    const summary = {
      id: crypto.randomUUID(),
      name: "Reference",
      excerpt: "# Saved",
      createdAt: new Date("2026-07-01T00:00:00.000Z"),
      updatedAt: new Date("2026-07-02T00:00:00.000Z"),
    };
    const wire = JSON.parse(
      JSON.stringify({ notes: [toNoteSummaryResponse(summary)] }),
    );

    expect(NotesResponseDTO.parse(wire).notes).toEqual([
      {
        ...summary,
        createdAt: "2026-07-01T00:00:00.000Z",
        updatedAt: "2026-07-02T00:00:00.000Z",
      },
    ]);
    const { excerpt: _excerpt, ...withoutExcerpt } = wire.notes[0];
    expect(
      NotesResponseDTO.safeParse({ notes: [withoutExcerpt] }).success,
    ).toBe(false);
  });

  test("accepts Markdown without trimming it", () => {
    const markdown = "  indented\n\n";
    expect(
      CreateNoteRequestDTO.parse({ name: "Draft", markdown }).markdown,
    ).toBe(markdown);
    expect(SaveNoteRequestDTO.parse({ markdown }).markdown).toBe(markdown);
    expect(
      RefineNoteRequestDTO.parse({
        instruction: "  Organize this  ",
        markdown,
      }),
    ).toEqual({ instruction: "Organize this", markdown });
  });
});
