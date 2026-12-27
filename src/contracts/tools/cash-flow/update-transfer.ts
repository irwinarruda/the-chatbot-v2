import { z } from "zod";

export const UpdateTransferToolDTO = z
  .object({
    transfer_id: z
      .uuid()
      .describe("transferId returned by get_latest_transactions"),
    from: z
      .string()
      .trim()
      .min(1)
      .describe("Exact source account name from get_bank_accounts"),
    to: z
      .string()
      .trim()
      .min(1)
      .describe("Exact destination account name from get_bank_accounts"),
    value: z
      .number()
      .finite()
      .positive()
      .multipleOf(0.01)
      .describe("Amount transferred (positive number)"),
    date: z.iso.date().describe("ISO-8601 date of the transfer"),
    description: z
      .string()
      .trim()
      .max(160)
      .describe("Description of the transfer; may be an empty string"),
  })
  .refine((input) => input.from !== input.to, {
    path: ["to"],
    message: "Choose a different destination account",
  });

export type UpdateTransferToolDTO = z.infer<typeof UpdateTransferToolDTO>;
