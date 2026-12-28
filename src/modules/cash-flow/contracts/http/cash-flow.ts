import { z } from "zod";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";

export const CashFlowTransactionResponseDTO = z.object({
  transferId: z.uuid().optional(),
  paymentId: z.string().optional(),
  position: z.number().int().nonnegative(),
  date: z.iso.date(),
  value: z.number().finite(),
  type: z.enum(CashFlowTransactionType),
  category: z.string(),
  description: z.string(),
  bankAccount: z.string(),
});

export type CashFlowTransactionResponseDTO = z.infer<
  typeof CashFlowTransactionResponseDTO
>;

export const DeleteCashFlowTransactionRequestDTO =
  CashFlowTransactionResponseDTO.pick({
    date: true,
    value: true,
    category: true,
    description: true,
    bankAccount: true,
  });

export type DeleteCashFlowTransactionRequestDTO = z.infer<
  typeof DeleteCashFlowTransactionRequestDTO
>;

export const CashFlowBankAccountStatusResponseDTO = z.object({
  bankAccount: z.string(),
  balance: z.number().finite(),
});

export type CashFlowBankAccountStatusResponseDTO = z.infer<
  typeof CashFlowBankAccountStatusResponseDTO
>;

export const CashFlowDashboardResponseDTO = z.object({
  transactions: z.array(CashFlowTransactionResponseDTO),
  bankAccounts: z.array(z.string()),
  expenseCategories: z.array(z.string()),
  earningCategories: z.array(z.string()),
  bankAccountStatuses: z.array(CashFlowBankAccountStatusResponseDTO),
});

export type CashFlowDashboardResponseDTO = z.infer<
  typeof CashFlowDashboardResponseDTO
>;

export const CreateCashFlowTransactionRequestDTO = z.object({
  type: z.enum(CashFlowTransactionType),
  date: z.iso.date(),
  value: z.number().finite().positive(),
  category: z.string().trim().min(1),
  description: z.string().trim().min(1),
  bankAccount: z.string().trim().min(1),
});

export type CreateCashFlowTransactionRequestDTO = z.infer<
  typeof CreateCashFlowTransactionRequestDTO
>;

export const UpdateCashFlowTransactionRequestDTO = z.object({
  current: DeleteCashFlowTransactionRequestDTO,
  next: CreateCashFlowTransactionRequestDTO,
});

export type UpdateCashFlowTransactionRequestDTO = z.infer<
  typeof UpdateCashFlowTransactionRequestDTO
>;

export const SyncCashFlowBankAccountRequestDTO = z.object({
  date: z.iso.date(),
  currentBalance: z.number().finite(),
  category: z.string().trim().min(1),
  description: z.string().trim().min(1),
  bankAccount: z.string().trim().min(1),
});

export type SyncCashFlowBankAccountRequestDTO = z.infer<
  typeof SyncCashFlowBankAccountRequestDTO
>;
