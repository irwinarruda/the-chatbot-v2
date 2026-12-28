import { mockDb } from "~/client/mock/db";
import type { ICashFlowRepository } from "~/modules/cash-flow/client/app/repositories/ICashFlowRepository";
import type {
  CashFlowTransactionResponseDTO,
  CreateCashFlowTransactionRequestDTO,
} from "~/modules/cash-flow/contracts/http/cash-flow";

export class TestCashFlowRepository implements ICashFlowRepository {
  async load() {
    return mockDb.cashFlow;
  }

  async create(dto: CreateCashFlowTransactionRequestDTO) {
    const { transactions } = mockDb.cashFlow;
    transactions.push({
      position: transactions.length,
      date: dto.date,
      value: dto.type === "Expense" ? -Math.abs(dto.value) : dto.value,
      type: dto.type,
      category: dto.category,
      description: dto.description,
      bankAccount: dto.bankAccount,
    });
  }

  async sync() {}

  async updateTransaction(
    transaction: CashFlowTransactionResponseDTO,
    dto: CreateCashFlowTransactionRequestDTO,
  ) {
    mockDb.cashFlow.transactions = mockDb.cashFlow.transactions.map((item) => {
      if (item.position !== transaction.position) return item;
      return {
        ...item,
        date: dto.date,
        value: dto.type === "Expense" ? -Math.abs(dto.value) : dto.value,
        type: dto.type,
        category: dto.category,
        description: dto.description,
        bankAccount: dto.bankAccount,
      };
    });
  }

  async deleteTransaction(transaction: CashFlowTransactionResponseDTO) {
    mockDb.cashFlow.transactions = mockDb.cashFlow.transactions
      .filter((item) => item.position !== transaction.position)
      .map((item, position) => ({ ...item, position }));
  }

  async createTransfer() {}

  async replaceTransfer() {}

  async deleteTransfer() {}

  async getSpreadsheetPicker() {
    return { accessToken: "demo-token", appId: "", developerKey: "" };
  }

  async connectSpreadsheet() {}
}
