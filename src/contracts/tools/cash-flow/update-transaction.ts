import { z } from "zod";
import { CreateCashFlowTransactionRequestDTO } from "~/contracts/http/cash-flow/cash-flow";
import { DeleteTransactionToolDTO } from "~/contracts/tools/cash-flow/delete-transaction";

export const UpdateTransactionToolDTO = z.object({
  current: DeleteTransactionToolDTO,
  next: CreateCashFlowTransactionRequestDTO.describe(
    "The complete corrected transaction. Repeat the fields that do not change. value is always positive: type says whether it is an Expense or an Earning",
  ),
});

export type UpdateTransactionToolDTO = z.infer<typeof UpdateTransactionToolDTO>;
