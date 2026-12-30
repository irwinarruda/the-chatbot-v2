import type { z } from "zod";
import type { Tool } from "~/modules/chat/contracts/tools/tool";
import type { User } from "~/modules/identity/domain/user";
import type { AuthService } from "~/modules/identity/server/services/auth.service";
import { UnauthorizedException } from "~/server/shared/errors/application-errors";
import type { AiToolContext, RegisteredTool } from "./tool-executor.service";

type ToolOptions = Pick<RegisteredTool, "isParallelSafe" | "afterRound">;

export class ToolRouter {
  readonly tools: RegisteredTool[] = [];

  constructor(private readonly auth: AuthService) {}

  handle<Input extends z.ZodType>(
    tool: Tool<Input>,
    handler: (
      input: z.output<Input>,
      context: AiToolContext,
    ) => Promise<unknown>,
    options: ToolOptions = {},
  ): void {
    this.tools.push({
      ...tool,
      ...options,
      async run(args, context) {
        return handler(tool.inputSchema.parse(args), context);
      },
    });
  }

  handleForUser<Input extends z.ZodType>(
    tool: Tool<Input>,
    handler: (
      input: z.output<Input>,
      user: User,
      context: AiToolContext,
    ) => Promise<unknown>,
    options: ToolOptions = {},
  ) {
    this.handle(
      tool,
      async (input, context) =>
        handler(input, await this.requireUser(context), context),
      options,
    );
  }

  async requireUser(context: AiToolContext): Promise<User> {
    if (!context.idUser) {
      throw new UnauthorizedException("Authenticated user is required");
    }
    const user = await this.auth.getUserById(context.idUser);
    if (!user) {
      throw new UnauthorizedException("Authenticated user was not found");
    }
    return user;
  }
}
