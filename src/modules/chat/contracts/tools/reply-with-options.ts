import { z } from "zod";
import { defineTool } from "~/modules/chat/contracts/tools/tool";

export const replyWithOptions = defineTool({
  name: "reply_with_options",
  description: [
    "Send your final reply as one WhatsApp message with tappable buttons under it.",
    "`message` is the whole message body and each entry of `options` becomes one button.",
    "Call it alone, after every other tool has finished. Text written outside this call is delivered as a separate message before the buttons, so the user reads the reply twice. Put everything you want to say inside `message`.",
    'WhatsApp refuses the whole message when a button label is longer than 20 characters. Keep each label to 1 to 3 short words, such as "Sim", "Não", "Confirmar" or "Cancelar".',
  ].join("\n"),
  inputSchema: z
    .object({
      message: z
        .string()
        .trim()
        .min(1)
        .describe(
          "The whole message body shown above the buttons. Include everything for this reply, such as what was done and the balances, and end with the question.",
        ),
      options: z
        .array(
          z
            .string()
            .trim()
            .min(1)
            .max(20, "A button label has at most 20 characters")
            .describe("Button label, at most 20 characters."),
        )
        .min(1)
        .max(3)
        .describe("1 to 3 button labels."),
    })
    .strict(),
  mutating: false,
});
