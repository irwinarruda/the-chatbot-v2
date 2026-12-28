import { z } from "zod";
import { ToolTopic } from "~/modules/chat/domain/tool-exposure";
import { orquestrator } from "~/tests/support/orchestrator";

const context = { idUser: "user", publicOrigin: "https://app.test" };

function callMcp(method: string, params?: Record<string, unknown>) {
  return orquestrator.mcpService.handleMessage(
    { jsonrpc: "2.0", id: 1, method, params },
    context,
  );
}

describe("the tools", () => {
  test("reach the chat model with the same names, order, texts and schemas", () => {
    const tools = orquestrator.aiToolService
      .getDefinitions()
      .map(({ name, description, inputSchema }) => ({
        name,
        isMutating: orquestrator.aiToolService.isMutating(name),
        description,
        parameters: z.toJSONSchema(inputSchema),
      }));

    expect(JSON.stringify(tools, undefined, 2)).toMatchSnapshot();
  });

  test("reach an MCP client through the same four tools", async () => {
    const response = await callMcp("tools/list");

    expect(JSON.stringify(response, undefined, 2)).toMatchSnapshot();
  });

  test.each(Object.values(ToolTopic))(
    "reach an MCP client with the same %s operations",
    async (topic) => {
      const response = await callMcp("tools/call", {
        name: "chatbot_guide",
        arguments: { topic },
      });
      const { result } = z
        .object({
          result: z.object({
            content: z.array(z.object({ text: z.string() })),
          }),
        })
        .parse(response);
      const guide: unknown = JSON.parse(result.content[0].text);

      expect(JSON.stringify(guide, undefined, 2)).toMatchSnapshot();
    },
  );
});
