import type { SaveSpreadsheetTransferDTO } from "~/contracts/http/cash-flow/cash-flow-transfer";
import { ValidationException } from "~/domain/shared/domain-errors";
import type { GoogleSheetsConfig } from "~/server/shared/config/config";
import { ServiceException } from "~/server/shared/errors/application-errors";
import type {
  AddEarningDTO,
  AddExpenseDTO,
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowSpreadsheetGateway,
  SheetConfigDTO,
  TransactionDTO,
} from "./cash-flow-spreadsheet";

export class TestCashFlowSpreadsheetGateway
  implements CashFlowSpreadsheetGateway
{
  private static transactions: TransactionDTO[] = [];
  validSheetId: string;

  constructor(googleSheetsConfig: GoogleSheetsConfig) {
    this.validSheetId = googleSheetsConfig.testSheetId;
  }

  private static validateAccessToken(accessToken: string | undefined) {
    if (accessToken !== "ya29.a0ARrdaM9test_access_token_123456789") {
      throw new ValidationException("Invalid access token");
    }
  }

  reset(): void {
    TestCashFlowSpreadsheetGateway.transactions = [];
  }

  async saveTransfer(
    dto: SaveSpreadsheetTransferDTO,
    replace: boolean,
  ): Promise<void> {
    const transactions = await this.getAllTransactions(dto);
    const existing = transactions.filter((item) => item.transferId === dto.id);
    if ((replace || existing.length > 0) && existing.length !== 2)
      throw new ValidationException("The linked transfer could not be found");
    if (!replace && existing.length > 0) return;
    const common = {
      sheetId: dto.sheetId,
      transferId: dto.id,
      date: dto.date,
      category: dto.category,
      description: dto.description,
    };
    const entries = [
      { ...common, value: -dto.value, bankAccount: dto.from },
      { ...common, value: dto.value, bankAccount: dto.to },
    ];
    if (replace) {
      existing.forEach((item, index) => {
        Object.assign(item, entries[index]);
      });
      return;
    }
    transactions.push(...entries);
  }

  async addBillPayment(
    dto: AddExpenseDTO & { paymentId: string },
  ): Promise<TransactionDTO> {
    const transactions = await this.getAllTransactions(dto);
    const existing = transactions.find(
      (item) => item.paymentId === dto.paymentId,
    );
    if (existing) return existing;
    const transaction = {
      sheetId: dto.sheetId,
      date: dto.date,
      value: -Math.abs(dto.value),
      category: dto.category,
      description: dto.description,
      bankAccount: dto.bankAccount,
      paymentId: dto.paymentId,
    };
    transactions.push(transaction);
    return transaction;
  }

  async addTransaction(transaction: AddTransactionDTO): Promise<void> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      transaction.sheetAccessToken,
    );
    if (transaction.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    TestCashFlowSpreadsheetGateway.transactions.push({
      sheetId: transaction.sheetId,
      date: new Date(transaction.date.toDateString()),
      value: transaction.value,
      category: transaction.category,
      description: transaction.description,
      bankAccount: transaction.bankAccount,
    });
  }

  async addExpense(expense: AddExpenseDTO): Promise<void> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      expense.sheetAccessToken,
    );
    expense.value = Math.abs(expense.value) * -1;
    await this.addTransaction(expense);
  }

  async addEarning(earning: AddEarningDTO): Promise<void> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      earning.sheetAccessToken,
    );
    earning.value = Math.abs(earning.value);
    await this.addTransaction(earning);
  }

  async updateTransaction(
    sheetConfig: SheetConfigDTO,
    position: number,
    expected: TransactionDTO,
    transaction: TransactionDTO,
  ): Promise<void> {
    const transactions = await this.getAllTransactions(sheetConfig);
    const current = transactions[position];
    if (!current) {
      throw new ValidationException(
        "The transaction could not be found",
        "Reload the cash flow and try again",
      );
    }
    if (
      current.date.getTime() !== expected.date.getTime() ||
      current.value !== expected.value ||
      current.category !== expected.category ||
      current.description !== expected.description ||
      current.bankAccount !== expected.bankAccount ||
      current.transferId !== expected.transferId ||
      current.paymentId !== expected.paymentId
    ) {
      throw new ValidationException(
        "This transaction changed in the spreadsheet",
        "Reload the cash flow and try again",
      );
    }
    Object.assign(current, {
      ...transaction,
      transferId: current.transferId,
      paymentId: current.paymentId,
    });
  }

  async deleteTransactions(
    sheetConfig: SheetConfigDTO,
    positions: number[],
  ): Promise<void> {
    const transactions = await this.getAllTransactions(sheetConfig);
    if (positions.some((position) => !transactions[position])) {
      throw new ValidationException(
        "The transaction could not be found",
        "Reload the cash flow and try again",
      );
    }
    TestCashFlowSpreadsheetGateway.transactions = transactions.filter(
      (_, position) => !positions.includes(position),
    );
  }

  async getAllTransactions(
    sheetConfig: SheetConfigDTO,
  ): Promise<TransactionDTO[]> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    return TestCashFlowSpreadsheetGateway.transactions;
  }

  async getLatestTransactions(
    sheetConfig: SheetConfigDTO,
    limit: number,
  ): Promise<TransactionDTO[]> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    const transactions = TestCashFlowSpreadsheetGateway.transactions;
    const safeLimit = Math.max(0, Math.floor(limit));
    if (safeLimit === 0 || transactions.length === 0) return [];
    return transactions.slice(Math.max(0, transactions.length - safeLimit));
  }

  async getLastTransaction(
    sheetConfig: SheetConfigDTO,
  ): Promise<TransactionDTO | undefined> {
    const [last] = await this.getLatestTransactions(sheetConfig, 1);
    return last;
  }

  async getExpenseCategories(sheetConfig: SheetConfigDTO): Promise<string[]> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    return ["Telefone, internet e TV", "Delivery"];
  }

  async getEarningCategories(sheetConfig: SheetConfigDTO): Promise<string[]> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    return ["Salário", "Outras Receitas"];
  }

  async getTransferCategory(sheetConfig: SheetConfigDTO): Promise<string> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    return "Transferência de contas";
  }

  async getBankAccount(sheetConfig: SheetConfigDTO): Promise<string[]> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    return ["NuConta", "Caju"];
  }

  async getBankAccountsStatus(
    sheetConfig: SheetConfigDTO,
    date = new Date(),
  ): Promise<BankAccountStatusDTO[]> {
    TestCashFlowSpreadsheetGateway.validateAccessToken(
      sheetConfig.sheetAccessToken,
    );
    if (sheetConfig.sheetId !== this.validSheetId) {
      throw new ServiceException(
        undefined,
        "The provided sheet ID is not valid",
      );
    }
    const balances = new Map<string, number>();
    for (const transaction of TestCashFlowSpreadsheetGateway.transactions) {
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
    const orderedAccounts = [
      ...accountOrder,
      ...[...balances.keys()].filter(
        (account) => !accountOrder.includes(account),
      ),
    ];
    return orderedAccounts
      .map((bankAccount) => ({
        bankAccount,
        balance: balances.get(bankAccount) ?? 0,
      }))
      .filter((item) => item.balance !== 0);
  }

  getSpreadsheetIdByUrl(url: string): string {
    if (!url.includes("docs.google.com/spreadsheets")) {
      throw new ValidationException(
        "Invalid url",
        "Please provide a valid Google Sheets URL",
      );
    }
    const parts = url.split("/");
    const id = parts[5];
    if (!id) {
      throw new ValidationException(
        "Invalid url",
        "Please provide a valid Google Sheets URL",
      );
    }
    return id;
  }
}
