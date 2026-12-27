import type { z } from "zod";
import { CashFlowTransactionResponseDTO } from "~/contracts/http/cash-flow/cash-flow";

export const DeleteTransactionToolDTO = CashFlowTransactionResponseDTO.pick({
  position: true,
  date: true,
  value: true,
  category: true,
  description: true,
  bankAccount: true,
}).describe(
  "The transaction exactly as get_latest_transactions returned it, with its signed value",
);

export type DeleteTransactionToolDTO = z.infer<typeof DeleteTransactionToolDTO>;
