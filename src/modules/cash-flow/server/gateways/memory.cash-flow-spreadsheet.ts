import type { CashFlowDashboardDTO } from "~/modules/cash-flow/domain/cash-flow-commands";
import { formatCashFlowDate } from "~/modules/cash-flow/domain/cash-flow-date";
import type {
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowListsDTO,
  SaveSpreadsheetTransferDTO,
  SheetConfigDTO,
  TransactionDTO,
} from "~/modules/cash-flow/domain/cash-flow-transaction";
import type { GoogleSheetsConfig } from "~/server/shared/config/config";
import { ServiceException } from "~/server/shared/errors/application-errors";
import { calendarDate } from "~/shared/domain/calendar-date";
import { assertValid } from "~/shared/domain/domain-errors";
import type { CashFlowSpreadsheetGateway } from "./cash-flow-spreadsheet";

const accountOrder = [
  "Dinheiro",
  "Banco do Brasil",
  "Itaú",
  "Bradesco",
  "Santander",
  "Banco Inter",
  "NuConta",
  "Corretora 1",
  "Corretora 2",
  "Corretora 3",
  "Cartão de Crédito - NuBank",
  "Cartão de Crédito - Banco do Brasil",
  "Cartão de Crédito - Inter",
  "Cartão de Crédito - Bradesco",
  "Caixinha Nubank",
  "Caju",
];

export class MemoryCashFlowSpreadsheetGateway
  implements CashFlowSpreadsheetGateway
{
  private transactions: TransactionDTO[] = [];

  constructor(private readonly googleSheetsConfig: GoogleSheetsConfig) {}

  reset(): void {
    this.transactions = [];
  }

  async saveTransfer(
    dto: SaveSpreadsheetTransferDTO,
    shouldReplace: boolean,
  ): Promise<void> {
    this.assertAccess(dto);
    const existing = this.transactions.filter(
      (item) => item.transferId === dto.id,
    );
    const isNew = existing.length === 0 && !shouldReplace;
    assertValid(
      isNew || existing.length === 2,
      "The linked transfer could not be found",
    );
    if (!isNew && !shouldReplace) return;
    const common = {
      sheetId: dto.sheetId,
      transferId: dto.id,
      date: toSheetDay(dto.date),
      category: dto.category,
      description: dto.description,
    };
    const entries = [
      { ...common, value: -dto.value, bankAccount: dto.from },
      { ...common, value: dto.value, bankAccount: dto.to },
    ];
    if (isNew) {
      this.transactions.push(...entries);
      return;
    }
    existing.forEach((item, index) => {
      Object.assign(item, entries[index]);
    });
  }

  async addBillPayment(
    dto: AddTransactionDTO & { paymentId: string },
  ): Promise<TransactionDTO> {
    this.assertAccess(dto);
    const existing = this.transactions.find(
      (item) => item.paymentId === dto.paymentId,
    );
    if (existing) return existing;
    const transaction = {
      sheetId: dto.sheetId,
      date: toSheetDay(dto.date),
      value: -Math.abs(dto.value),
      category: dto.category,
      description: dto.description,
      bankAccount: dto.bankAccount,
      paymentId: dto.paymentId,
    };
    this.transactions.push(transaction);
    return transaction;
  }

  async addTransaction(transaction: AddTransactionDTO): Promise<void> {
    this.assertAccess(transaction);
    this.transactions.push({
      sheetId: transaction.sheetId,
      date: toSheetDay(transaction.date),
      value: transaction.value,
      category: transaction.category,
      description: transaction.description,
      bankAccount: transaction.bankAccount,
    });
  }

  async updateTransaction(
    sheetConfig: SheetConfigDTO,
    position: number,
    change: (current: TransactionDTO) => TransactionDTO,
  ): Promise<void> {
    this.assertAccess(sheetConfig);
    const current = this.transactions[position];
    assertValid(
      current,
      "The transaction could not be found",
      "Reload the cash flow and try again",
    );
    Object.assign(current, {
      ...change(current),
      transferId: current.transferId,
      paymentId: current.paymentId,
    });
  }

  async deleteTransactions(
    sheetConfig: SheetConfigDTO,
    select: (transactions: TransactionDTO[]) => number[],
  ): Promise<void> {
    this.assertAccess(sheetConfig);
    const positions = select(this.transactions);
    assertValid(
      positions.every((position) => this.transactions[position]),
      "The transaction could not be found",
      "Reload the cash flow and try again",
    );
    this.transactions = this.transactions.filter(
      (_, position) => !positions.includes(position),
    );
  }

  async getAllTransactions(
    sheetConfig: SheetConfigDTO,
  ): Promise<TransactionDTO[]> {
    this.assertAccess(sheetConfig);
    return this.transactions;
  }

  async getDashboard(
    sheetConfig: SheetConfigDTO,
    date: Date,
  ): Promise<CashFlowDashboardDTO> {
    const lists = await this.getLists(sheetConfig);
    return {
      transactions: this.transactions,
      bankAccounts: lists.bankAccounts,
      expenseCategories: lists.expenseCategories,
      earningCategories: lists.earningCategories,
      bankAccountStatuses: await this.getBankAccountsStatus(sheetConfig, date),
    };
  }

  async getLists(sheetConfig: SheetConfigDTO): Promise<CashFlowListsDTO> {
    this.assertAccess(sheetConfig);
    return {
      expenseCategories: ["Telefone, internet e TV", "Delivery"],
      earningCategories: ["Salário", "Outras Receitas"],
      bankAccounts: ["NuConta", "Caju"],
      transferCategory: "Transferência de contas",
    };
  }

  async getBankAccountsStatus(
    sheetConfig: SheetConfigDTO,
    date: Date,
  ): Promise<BankAccountStatusDTO[]> {
    this.assertAccess(sheetConfig);
    const balances = new Map<string, number>();
    for (const transaction of this.transactions) {
      if (
        transaction.date.getFullYear() !== date.getFullYear() ||
        transaction.date.getMonth() > date.getMonth()
      ) {
        continue;
      }
      balances.set(
        transaction.bankAccount,
        (balances.get(transaction.bankAccount) ?? 0) + transaction.value,
      );
    }
    return [...new Set([...accountOrder, ...balances.keys()])]
      .map((bankAccount) => ({
        bankAccount,
        balance: balances.get(bankAccount) ?? 0,
      }))
      .filter((item) => item.balance !== 0);
  }

  private assertAccess({ sheetId, sheetAccessToken }: SheetConfigDTO): void {
    assertValid(
      sheetAccessToken === "ya29.a0ARrdaM9test_access_token_123456789",
      "Invalid access token",
    );
    if (sheetId !== this.googleSheetsConfig.testSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
  }
}

function toSheetDay(date: Date): Date {
  return calendarDate(formatCashFlowDate(date));
}
