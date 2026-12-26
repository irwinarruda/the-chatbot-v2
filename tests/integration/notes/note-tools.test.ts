import { beforeEach, describe, expect, test } from "vitest";
import { MessageContentType } from "~/domain/chat/message-content-type";
import { ToolResultStatus } from "~/domain/chat/tool-result-status";
import { orquestrator } from "~/tests/support/orchestrator";

describe("note AI tools", () => {
  beforeEach(async () => {
    await orquestrator.clearDatabase();
  });

  test("creates, lists, reads, and appends to a note", async () => {
    const user = await orquestrator.createUser();
    const page = await orquestrator.messagingService.receiveWebMessage(
      user.email ?? "",
      { text: "Anota minha ideia para um editor Markdown" },
    );
    const chat = page?.chat;
    const sourceMessage = chat?.messages[0];
    expect(chat).toBeDefined();
    expect(sourceMessage).toBeDefined();
    if (!chat || !sourceMessage) return;

    const created = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "create-note",
        name: "create_note",
        arguments: {
          name: "Editor Markdown",
          markdown: "# Ideia\n\nCriar um editor simples e agradável.",
        },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );
    expect(created.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: { note: { name: "Editor Markdown" } },
    });

    const [summary] = await orquestrator.noteService.listNotes(user.id);
    const note = await orquestrator.noteService.getNoteById(
      user.id,
      summary.id,
    );
    expect(note.idSourceMessage).toBe(sourceMessage.id);
    const listed = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "list-notes",
        name: "list_notes",
        arguments: { search: "Markdown" },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );
    expect(listed.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: {
        count: 1,
        notes: [
          {
            id: note.id,
            name: note.name,
            preview: note.markdown.replace(/\s+/g, " ").trim().slice(0, 180),
            updatedAt: note.updatedAt.toISOString(),
          },
        ],
      },
    });

    const appended = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "append-note",
        name: "append_to_note",
        arguments: {
          note_id: note.id,
          markdown: "## Link\n\nhttps://mdxeditor.dev",
        },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );
    expect(appended.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: { note: { markdown: expect.stringContaining("## Link") } },
    });

    const read = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "read-note",
        name: "read_note",
        arguments: { note_id: note.id },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );
    expect(read.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: { note: { markdown: expect.stringContaining("mdxeditor.dev") } },
    });
  });
});
