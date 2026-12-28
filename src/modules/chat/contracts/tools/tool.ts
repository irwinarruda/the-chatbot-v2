import type { z } from "zod";
import type { ToolExposureDTO } from "~/modules/chat/domain/tool-exposure";

export interface Tool<Input extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  inputSchema: Input;
  mutating: boolean;
  external?: ToolExposureDTO;
}

export function defineTool<Input extends z.ZodType>(tool: Tool<Input>) {
  return tool;
}
