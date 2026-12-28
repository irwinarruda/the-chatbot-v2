import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { WebChatResponseEventDTO } from "~/modules/chat/contracts/http/chat";
import { Chat } from "~/modules/chat/domain/chat";
import { ChatChannel } from "~/modules/chat/domain/chat-channel";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { MessageLocale } from "~/modules/chat/domain/message-locale";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";
import { streamWebChatResponse } from "~/modules/chat/server/controllers/stream-web-chat-response.controller";
import { ChatRepository } from "~/modules/chat/server/repositories/chat.repository";
import { orquestrator } from "~/tests/support/orchestrator";

const phoneNumber = "5511984444444";
const turnsBeforeCompaction = 8;

let webAddress: string;

async function sendWeb(text: string, clientMessageId?: string) {
  await orquestrator.receiveWebMessage(webAddress, {
    text,
    clientMessageId,
  });
}

async function sendWhatsApp(text: string, channelMessageId: string) {
  await orquestrator.messagingService.listenToMessage({
    channel: ChatChannel.WhatsApp,
    fromAddress: phoneNumber,
    channelMessageId,
    text,
  });
}

async function startSharedChat(text: string, channelMessageId: string) {
  await sendWhatsApp(text, channelMessageId);
  await orquestrator.database.sql`
    UPDATE chats SET web_address = ${webAddress}
  `;
}

async function seedTurns(count: number, label = "Message") {
  await sendWeb(`${label} 0`);
  await orquestrator.database.sql`
    WITH first_turn AS (
      SELECT * FROM messages
      WHERE turn_id = (
        SELECT turn_id FROM messages ORDER BY sequence DESC LIMIT 1
      )
    ),
    new_turns AS MATERIALIZED (
      SELECT
        number,
        gen_random_uuid() AS turn_id,
        gen_random_uuid() AS generation_id
      FROM generate_series(1, ${count - 1}::int) AS number
    ),
    new_generations AS (
      INSERT INTO ai_generations (
        id, id_chat, turn_id, provider, model, api,
        reasoning_effort, finish_reason, usage
      )
      SELECT
        t.generation_id, g.id_chat, t.turn_id, g.provider, g.model, g.api,
        g.reasoning_effort, g.finish_reason, g.usage
      FROM ai_generations g
      CROSS JOIN new_turns t
      WHERE g.id IN (SELECT generation_id FROM first_turn)
      ORDER BY t.number
    )
    INSERT INTO messages (
      id_chat, turn_id, role, audience, content, generation_id
    )
    SELECT
      m.id_chat, t.turn_id, m.role, m.audience,
      jsonb_set(
        m.content,
        '{text}',
        to_jsonb(
          replace(
            m.content->>'text',
            ${`${label} 0`}::text,
            ${`${label} `}::text || t.number
          )
        )
      ),
      CASE WHEN m.generation_id IS NOT NULL THEN t.generation_id END
    FROM first_turn m
    CROSS JOIN new_turns t
    ORDER BY t.number, m.sequence
  `;
}

async function readFullChat(): Promise<Chat> {
  const chat = await new ChatRepository(
    orquestrator.database,
  ).findByChannelAddress(webAddress, ChatChannel.Web);
  if (!chat) throw new Error("The chat was not created");
  return chat;
}

function readTurnChat(channelAddress: string, channel: ChatChannel) {
  return new ChatRepository(
    orquestrator.database,
  ).findUncompactedByChannelAddress(channelAddress, channel);
}

function lastModelTexts() {
  return orquestrator.aiGateway.lastRequest?.messages.map((message) =>
    message.content.type === MessageContentType.Text
      ? message.content.text
      : message.content.type,
  );
}

async function startUnconfirmedTurn(callId: string) {
  const chat = await readFullChat();
  const chats = new ChatRepository(orquestrator.database);
  const message = chat.addUserTextMessage("add 50");
  await chats.createMessage(message);
  const generation = chat.addGeneration({
    turnId: message.turnId,
    reasoningEffort: chat.reasoningEffort,
    finishReason: "tool_calls",
  });
  await chats.createGeneration(generation);
  await chats.createMessage(
    chat.addAssistantToolCall(message.turnId, generation.id, {
      type: MessageContentType.ToolCall,
      callId,
      name: "add_transaction",
      arguments: { type: "Expense", user_message: "50", value: 50 },
    }),
  );
  return { chat, chats, turnId: message.turnId };
}

async function moveSummaryCursorTo(sequence?: number) {
  const { database } = orquestrator;
  await database.sql`
    UPDATE chats SET conversation_summary = ${database.json({
      userProfile: ["Summary"],
      durableFacts: [],
      compactedThroughSequence: sequence,
    })}
  `;
}

describe("history loaded for a turn", () => {
  beforeEach(async () => {
    await orquestrator.clearDatabase();
    await orquestrator.addAllowedNumber(phoneNumber);
    const user = await orquestrator.createUser({ phoneNumber });
    webAddress = user.email ?? "";
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test("only the turns after the summary cursor are loaded, on both channels", async () => {
    await startSharedChat("Message from WhatsApp", "wa-first");
    await seedTurns(turnsBeforeCompaction);
    await sendWeb("/compact");
    const full = await readFullChat();
    const cursor = full.summary?.compactedThroughSequence ?? 0;
    const kept = full.messages.filter(
      (message) => Number(message.sequence) > cursor,
    );
    const keptTurnIds = new Set(kept.map((message) => message.turnId));

    const web = await readTurnChat(webAddress, ChatChannel.Web);
    const whatsApp = await readTurnChat(phoneNumber, ChatChannel.WhatsApp);

    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(full.messages.length);
    expect(web?.messages).toEqual(kept);
    expect(web?.generations).toEqual(
      full.generations.filter((item) => keptTurnIds.has(item.turnId)),
    );
    expect(web?.summary).toEqual(full.summary);
    expect(whatsApp).toEqual(web);
  });

  test("a WhatsApp turn does not read what the summary already covers", async () => {
    await startSharedChat("Message from WhatsApp", "wa-first");
    await seedTurns(turnsBeforeCompaction);
    await sendWeb("/compact");
    const restore = vi.spyOn(Chat, "restore");

    await sendWhatsApp("Next", "wa-next");

    expect(restore).toHaveBeenCalledOnce();
    const loaded = restore.mock.calls[0]?.[0].messages.map(
      (message) => message.text,
    );
    expect(loaded).toContain("Message 2");
    expect(loaded).not.toContain("Message 1");
  });

  test("a chat without a summary is loaded whole and an unknown address is not found", async () => {
    await seedTurns(3);

    await expect(readTurnChat(webAddress, ChatChannel.Web)).resolves.toEqual(
      await readFullChat(),
    );
    await expect(
      readTurnChat("nobody@example.com", ChatChannel.Web),
    ).resolves.toBeUndefined();
    await sendWeb("Next");
    expect(lastModelTexts()).toEqual([
      "Message 0",
      "Response to: Message 0",
      "Message 1",
      "Response to: Message 1",
      "Message 2",
      "Response to: Message 2",
      "Next",
    ]);
  });

  test("a chat compacted up to its last message still answers the next one", async () => {
    await seedTurns(2);
    const before = await readFullChat();
    await moveSummaryCursorTo(before.messages.at(-1)?.sequence);

    await sendWeb("Next");

    expect(lastModelTexts()).toEqual(["Next"]);
    expect(orquestrator.aiGateway.lastRequest?.memory).toMatchObject({
      userProfile: ["Summary"],
    });
    const after = await readFullChat();
    expect(after.messages.slice(0, -2)).toEqual(before.messages);
  });

  test("messages added on top of a partial history continue the saved sequence", async () => {
    await seedTurns(turnsBeforeCompaction);
    await sendWeb("/compact");
    const before = await readFullChat();
    orquestrator.aiGateway.scriptedResponses = [
      {
        toolCalls: [
          {
            type: MessageContentType.ToolCall,
            callId: "call-date",
            name: "get_current_datetime",
            arguments: {},
          },
        ],
        finishReason: "tool_calls",
      },
    ];

    await sendWeb("What day is it?");

    const after = await readFullChat();
    const added = after.messages.slice(before.messages.length);
    expect(after.messages.slice(0, before.messages.length)).toEqual(
      before.messages,
    );
    expect(added.map((message) => message.content.type)).toEqual([
      MessageContentType.Text,
      MessageContentType.ToolCall,
      MessageContentType.ToolResult,
      MessageContentType.Text,
    ]);
    const lastSequence = Number(before.messages.at(-1)?.sequence);
    expect(added.map((message) => message.sequence)).toEqual([
      lastSequence + 1,
      lastSequence + 2,
      lastSequence + 3,
      lastSequence + 4,
    ]);
    expect(lastModelTexts()?.slice(0, 2)).toEqual([
      "Message 2",
      "Response to: Message 2",
    ]);
  });

  test("a compacted chat can be compacted again", async () => {
    await seedTurns(turnsBeforeCompaction);
    await sendWeb("/compact");
    const first = await readFullChat();
    await seedTurns(3, "Later");
    await sendWeb("/compact");

    const second = await readFullChat();
    expect(
      orquestrator.aiGateway.summaryRequests
        .at(-1)
        ?.map((message) =>
          message.content.type === MessageContentType.Text
            ? message.content.text
            : undefined,
        ),
    ).toEqual([
      "Message 2",
      "Response to: Message 2",
      "Message 3",
      "Response to: Message 3",
      "Message 4",
      "Response to: Message 4",
    ]);
    expect(second.summary?.compactedThroughSequence).toBeGreaterThan(
      Number(first.summary?.compactedThroughSequence),
    );
    expect(second.messages.slice(0, first.messages.length)).toEqual(
      first.messages,
    );
  });

  test("an unconfirmed tool call from before the cursor is closed as unknown and never run again", async () => {
    await sendWeb("Message 0");
    const { chat, chats, turnId } = await startUnconfirmedTurn("call-lost");
    await sendWeb("Overlapping 0");
    await orquestrator.database.sql`
      DELETE FROM messages WHERE content->>'type' = 'toolResult'
    `;
    const compacted = await readFullChat();
    await moveSummaryCursorTo(compacted.messages.at(-1)?.sequence);
    await chats.createMessage(
      chat.addAssistantTextMessage("Still working", { turnId }),
    );
    const execute = vi.spyOn(orquestrator.aiToolService, "execute");

    await sendWeb("Did it work?");
    await sendWeb("And now?");

    const after = await readFullChat();
    const results = after.messages.filter(
      (message) => message.content.type === MessageContentType.ToolResult,
    );
    expect(execute).not.toHaveBeenCalled();
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      turnId,
      content: {
        callId: "call-lost",
        outcome: { status: ToolResultStatus.Unknown },
      },
    });
  });

  test("a confirmed tool call from before the cursor keeps its only result", async () => {
    await sendWeb("Message 0");
    const { chat, chats, turnId } = await startUnconfirmedTurn("call-done");
    await sendWeb("Overlapping 0");
    await orquestrator.database.sql`
      DELETE FROM messages WHERE content->>'type' = 'toolResult'
    `;
    const compacted = await readFullChat();
    await moveSummaryCursorTo(compacted.messages.at(-1)?.sequence);
    await chats.createMessage(
      chat.addToolResult(turnId, {
        type: MessageContentType.ToolResult,
        callId: "call-done",
        outcome: { status: ToolResultStatus.Succeeded, data: { saved: true } },
      }),
    );

    await sendWeb("Next");

    const results = (await readFullChat()).messages.filter(
      (message) => message.content.type === MessageContentType.ToolResult,
    );
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      content: { outcome: { status: ToolResultStatus.Succeeded } },
    });
  });

  test("a webhook delivered again after compaction is answered once", async () => {
    await startSharedChat("Old message", "wa-old");
    await seedTurns(turnsBeforeCompaction);
    await sendWeb("/compact");
    const before = await readFullChat();
    const requests = orquestrator.aiGateway.requests.length;

    await sendWhatsApp("Old message", "wa-old");
    await Promise.all([
      sendWhatsApp("New message", "wa-new"),
      sendWhatsApp("New message", "wa-new"),
    ]);
    await sendWhatsApp("New message", "wa-new");

    const after = await readFullChat();
    expect(orquestrator.aiGateway.requests).toHaveLength(requests + 1);
    expect(
      after.messages
        .slice(before.messages.length)
        .map((message) => message.text),
    ).toEqual(["New message", "Response to: New message"]);
  });

  test("the snapshot after a send still shows the compacted messages", async () => {
    await seedTurns(turnsBeforeCompaction);
    await sendWeb("/compact");
    const before = await readFullChat();

    const response = streamWebChatResponse(
      orquestrator.messagingService,
      orquestrator.server.services.aiModels,
      webAddress,
      { text: "Next", clientMessageId: crypto.randomUUID() },
      MessageLocale.PtBr,
      orquestrator.loggerGateway,
    );
    const events: WebChatResponseEventDTO[] = (await response.text())
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line));

    const snapshot = events.find((event) => event.type === "snapshot");
    expect(snapshot?.chat.messages.map((message) => message.id)).toEqual(
      (await readFullChat()).getChannelMessages().map((message) => message.id),
    );
    expect(snapshot?.chat.messages).toHaveLength(
      before.getChannelMessages().length + 2,
    );
  });
});
