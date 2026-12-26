import { beforeEach, describe, expect, test } from "vitest";
import { ZodError } from "zod";
import { ChatChannel } from "~/domain/chat/chat-channel";
import { Message } from "~/domain/chat/message";
import { MessageContentType } from "~/domain/chat/message-content-type";
import { ChatRepository } from "~/server/modules/chat/repositories/chat.repository";
import { orquestrator } from "~/tests/support/orchestrator";

async function createHistory() {
  const user = await orquestrator.createUser();
  const history = new ChatRepository(orquestrator.database);
  const messaging = orquestrator.messagingService;
  const page = await messaging.receiveWebMessage(
    user.email ?? "history@example.com",
    {
      text: "Source message",
      clientMessageId: crypto.randomUUID(),
    },
  );
  if (!page) throw new Error("The source chat was not created");
  const { chat } = page;
  return {
    user,
    history,
    messaging,
    chat,
    message: chat.messages[0],
    generation: chat.generations[0],
  };
}

describe("ChatRepository", () => {
  beforeEach(async () => {
    await orquestrator.clearDatabase();
  });

  test("source lookups preserve deleted-chat history and enforce user ownership", async () => {
    const { user, history, chat, message } = await createHistory();
    const otherUser = await orquestrator.createUser();
    await orquestrator.accountsService.deleteChat(chat.getChannelAddress());

    const messages = await history.getMessagesByIds(user.id, [message.id]);

    expect(messages).toHaveLength(1);
    expect(messages[0]).toBeInstanceOf(Message);
    expect(messages[0].toJSON()).toEqual(message.toJSON());
    await expect(
      history.getMessagesByIds(otherUser.id, [message.id]),
    ).resolves.toEqual([]);
    await expect(history.getMessagesByIds(user.id, [])).resolves.toEqual([]);
  });

  test("restores persisted usage and provider diagnostics without losing their contents", async () => {
    const { messaging, chat, generation } = await createHistory();
    const usage = {
      input: 12,
      output: 3,
      cacheRead: 2,
      cacheWrite: 0,
      totalTokens: 17,
      cost: {
        input: 0.1,
        output: 0.2,
        cacheRead: 0.01,
        cacheWrite: 0,
        total: 0.31,
      },
    };
    const diagnostics = [{ providerDetail: { nested: ["kept", 7] } }];
    const { database } = orquestrator;
    await database.sql`
      UPDATE ai_generations SET usage = ${database.json(usage)}, diagnostics = ${database.json(diagnostics)}
      WHERE id = ${generation.id}
    `;

    const restored = await messaging.getChatByChannelAddress(
      chat.getChannelAddress(),
      ChatChannel.Web,
    );

    expect(restored?.generations[0]?.usage).toEqual(usage);
    expect(restored?.generations[0]?.diagnostics).toEqual(diagnostics);
    expect(restored?.messages[0]).toBeInstanceOf(Message);
  });

  test.each([
    { field: "usage", value: { input: "not a number" } },
    { field: "diagnostics", value: { entries: [] } },
  ])(
    "rejects malformed persisted $field at restoration",
    async ({ field, value }) => {
      const { messaging, chat, generation } = await createHistory();
      const { database } = orquestrator;
      await database.sql`
      UPDATE ai_generations SET ${database.sql(field)} = ${database.json(value)}
      WHERE id = ${generation.id}
    `;

      await expect(
        messaging.getChatByChannelAddress(
          chat.getChannelAddress(),
          ChatChannel.Web,
        ),
      ).rejects.toThrow(ZodError);
    },
  );

  test("rejects malformed persisted conversation memory", async () => {
    const { messaging, chat } = await createHistory();
    const { database } = orquestrator;
    await database.sql`
      UPDATE chats SET conversation_summary = ${database.json({
        userProfile: "not an array",
        durableFacts: [],
        compactedThroughSequence: 1,
      })}
      WHERE id = ${chat.id}
    `;

    await expect(
      messaging.getChatByChannelAddress(
        chat.getChannelAddress(),
        ChatChannel.Web,
      ),
    ).rejects.toThrow(ZodError);
  });

  test("pages hold whole turns, each in one page, newest first", async () => {
    const { history, messaging, chat } = await createHistory();
    const { database } = orquestrator;
    const webAddress = chat.getChannelAddress();
    await database.sql`
      WITH turn AS (
        SELECT n, gen_random_uuid() AS id, gen_random_uuid() AS generation_id
        FROM generate_series(1, 6) n
      ), generation AS (
        INSERT INTO ai_generations (id, id_chat, turn_id, reasoning_effort, finish_reason, created_at)
        SELECT generation_id, ${chat.id}, id, 'off', 'stop', now() FROM turn
      )
      INSERT INTO messages (id, id_chat, turn_id, role, audience, content, generation_id, created_at, updated_at)
      SELECT gen_random_uuid(), ${chat.id}, turn.id, part.role, part.audience, part.content, part.generation_id, now(), now()
      FROM turn CROSS JOIN LATERAL (VALUES
        (n * 10, 'User', 'Both', jsonb_build_object('type', 'text', 'text', 'Question ' || n), NULL::uuid),
        (n * 10 + 1, 'Assistant', 'Model', jsonb_build_object('type', 'toolCall', 'callId', 'call', 'name', 'list_todos', 'arguments', '{}'::jsonb), generation_id),
        (n * 10 + 12, 'Tool', 'Model', jsonb_build_object('type', 'toolResult', 'callId', 'call', 'outcome', jsonb_build_object('status', 'succeeded')), generation_id),
        (n * 10 + 13, 'Assistant', 'Both', jsonb_build_object('type', 'text', 'text', 'Answer ' || n), generation_id)
      ) part(position, role, audience, content, generation_id)
      WHERE n < 6 OR part.role = 'User'
      ORDER BY part.position
    `;
    const whole = await messaging.getChatByChannelAddress(
      webAddress,
      ChatChannel.Web,
    );
    const pages = [];
    let before: number | undefined;
    do {
      const page = await history.findPageByWebAddress(webAddress, 3, before);
      if (!page) throw new Error("The chat has no page");
      pages.push(page);
      before = page.olderCursor;
    } while (before !== undefined);

    expect(
      pages.map((page) => page.chat.getChannelMessages().map((m) => m.text)),
    ).toEqual([
      ["Question 4", "Question 5", "Answer 4", "Question 6", "Answer 5"],
      [
        "Question 1",
        "Question 2",
        "Answer 1",
        "Question 3",
        "Answer 2",
        "Answer 3",
      ],
      ["Source message", "Response to: Source message"],
    ]);
    const paged = pages.flatMap((page) => page.chat.messages);
    paged.sort(
      (first, second) => (first.sequence ?? 0) - (second.sequence ?? 0),
    );
    expect(paged).toEqual(whole?.messages);
    expect(
      [...pages].reverse().flatMap((page) => page.chat.generations),
    ).toEqual(whole?.generations);
    for (const { chat: page } of pages) {
      const callTurns = page.messages
        .filter((m) => m.content.type === MessageContentType.ToolCall)
        .map((m) => m.turnId);
      const resultTurns = page.messages
        .filter((m) => m.content.type === MessageContentType.ToolResult)
        .map((m) => m.turnId);
      expect(resultTurns).toEqual(callTurns);
    }
  });

  test("a page before the first message is empty", async () => {
    const { history, chat, message } = await createHistory();

    const page = await history.findPageByWebAddress(
      chat.getChannelAddress(),
      3,
      message.sequence,
    );

    expect(page?.chat.messages).toEqual([]);
    expect(page?.chat.generations).toEqual([]);
    expect(page?.olderCursor).toBeUndefined();
  });

  test("a send answers with the newest page while the model still reads the whole chat", async () => {
    const { user, messaging, chat } = await createHistory();
    const { database } = orquestrator;
    await database.sql`
      INSERT INTO messages (id, id_chat, turn_id, role, audience, content, created_at, updated_at)
      SELECT gen_random_uuid(), ${chat.id}, turn_id, role, 'Both', jsonb_build_object('type', 'text', 'text', role || ' ' || n), now(), now()
      FROM (SELECT n, gen_random_uuid() AS turn_id FROM generate_series(1, 30) n) turn
      CROSS JOIN (VALUES (1, 'User'), (2, 'Assistant')) part(position, role)
      ORDER BY n, position
    `;

    const page = await messaging.receiveWebMessage(user.email ?? "", {
      text: "Newest question",
      clientMessageId: crypto.randomUUID(),
    });

    expect(page?.chat.messages).toHaveLength(40);
    expect(page?.chat.messages[0]?.text).toBe("User 12");
    expect(page?.chat.messages.at(-1)?.text).toBe(
      "Response to: Newest question",
    );
    expect(page?.olderCursor).toBe(page?.chat.messages[0]?.sequence);
    expect(JSON.stringify(orquestrator.aiGateway.requests.at(-1))).toContain(
      "Source message",
    );
  });
});
