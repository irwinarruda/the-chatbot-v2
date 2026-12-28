import { v4 as uuidv4 } from "uuid";
import type { CashFlowSpreadsheetPickerResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow-spreadsheet";
import type {
  CashFlowAddTransactionDTO,
  CashFlowDashboardDTO,
  CashFlowDeleteTransactionDTO,
  CashFlowEntryDTO,
  CashFlowSyncBankAccountBalanceDTO,
  CashFlowTransferDTO,
  CashFlowUpdateTransactionDTO,
} from "~/modules/cash-flow/domain/cash-flow-commands";
import { formatCashFlowDate } from "~/modules/cash-flow/domain/cash-flow-date";
import {
  CashFlowSpreadsheet,
  parseSpreadsheetId,
} from "~/modules/cash-flow/domain/cash-flow-spreadsheet";
import type {
  BankAccountStatusDTO,
  CashFlowListsDTO,
  SheetConfigDTO,
  TransactionDTO,
} from "~/modules/cash-flow/domain/cash-flow-transaction";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import type { CashFlowSpreadsheetGateway } from "~/modules/cash-flow/server/gateways/cash-flow-spreadsheet";
import type { CashFlowSpreadsheetRepository } from "~/modules/cash-flow/server/repositories/cash-flow-spreadsheet.repository";
import type { User } from "~/modules/identity/domain/user";
import type { AuthService } from "~/modules/identity/server/services/auth.service";
import type { GoogleSheetsConfig } from "~/server/shared/config/config";
import { NotFoundException } from "~/server/shared/errors/application-errors";
import { assertValid } from "~/shared/domain/domain-errors";

export class CashFlowService {
  constructor(
    private readonly spreadsheets: CashFlowSpreadsheetRepository,
    private readonly auth: AuthService,
    private readonly cashFlowSpreadsheet: CashFlowSpreadsheetGateway,
    private readonly googleSheetsConfig: GoogleSheetsConfig,
    private readonly clock: () => Date,
  ) {}

  createSpreadsheetConnectUrl(url: string): string {
    const sheetId = parseSpreadsheetId(url);
    const connectUrl = new URL(this.googleSheetsConfig.connectUrl);
    connectUrl.searchParams.set("spreadsheet", sheetId);
    return connectUrl.toString();
  }

  async getSpreadsheetPicker(
    phoneNumber: string,
  ): Promise<CashFlowSpreadsheetPickerResponseDTO> {
    const { idUser, accessToken } = await this.openGoogleAccount(
      phoneNumber,
      "User not found",
    );
    const sheet = await this.spreadsheets.get(idUser);
    return {
      accessToken,
      appId: this.googleSheetsConfig.pickerAppId,
      developerKey: this.googleSheetsConfig.pickerApiKey,
      spreadsheetId: sheet?.idSheet,
    };
  }

  async addSpreadsheetUrl(phoneNumber: string, url: string): Promise<void> {
    const user = await this.auth.getUserByPhoneNumber(phoneNumber);
    if (!user) throw new NotFoundException("User not found");
    const sheetId = parseSpreadsheetId(url);
    const existing = await this.spreadsheets.get(user.id);
    if (existing) {
      existing.idSheet = sheetId;
      existing.updatedAt = this.clock();
      await this.spreadsheets.save(existing);
      return;
    }
    const sheet = new CashFlowSpreadsheet();
    sheet.idUser = user.id;
    sheet.idSheet = sheetId;
    await this.spreadsheets.create(sheet);
  }

  async getAllTransactions(phoneNumber: string): Promise<TransactionDTO[]> {
    return this.cashFlowSpreadsheet.getAllTransactions(
      await this.openSheet(phoneNumber),
    );
  }

  async getDashboard(
    phoneNumber: string,
    date = this.clock(),
  ): Promise<CashFlowDashboardDTO> {
    return this.cashFlowSpreadsheet.getDashboard(
      await this.openSheet(phoneNumber),
      date,
    );
  }

  async getLastTransaction(
    phoneNumber: string,
  ): Promise<TransactionDTO | undefined> {
    return (await this.getAllTransactions(phoneNumber)).at(-1);
  }

  async deleteLastTransaction(phoneNumber: string): Promise<void> {
    await this.deleteTransactions(phoneNumber, (transactions) => {
      assertValid(
        transactions.length > 0,
        "There are no items to be deleted",
        "Verify if deleting is the correct operation",
      );
      return getPositionsToRemove(transactions, transactions.length - 1);
    });
  }

  async deleteTransaction(
    transaction: CashFlowDeleteTransactionDTO,
  ): Promise<void> {
    const { phoneNumber, position } = transaction;
    await this.deleteTransactions(phoneNumber, (transactions) => {
      assertUnchanged(transactions[position], transaction);
      return getPositionsToRemove(transactions, position);
    });
  }

  async updateTransaction(dto: CashFlowUpdateTransactionDTO): Promise<void> {
    const { type, ...entry } = dto.next;
    assertEntry(entry);
    const sheet = await this.openSheet(dto.phoneNumber);
    await this.spreadsheets.withLock(sheet.sheetId, () =>
      this.cashFlowSpreadsheet.updateTransaction(
        sheet,
        dto.position,
        (current) => {
          assertUnchanged(current, dto.current);
          assertValid(
            !current.transferId,
            "Transfers are edited as a linked pair",
            "Edit the transfer instead of one of its entries",
          );
          assertValid(
            !current.paymentId || type === CashFlowTransactionType.Expense,
            "A bill payment must stay an expense",
          );
          return {
            sheetId: sheet.sheetId,
            ...entry,
            value: toSignedValue(type, entry.value),
          };
        },
      ),
    );
  }

  async addTransaction({
    phoneNumber,
    type,
    ...entry
  }: CashFlowAddTransactionDTO): Promise<void> {
    assertEntry(entry);
    const sheet = await this.openSheet(phoneNumber);
    await this.spreadsheets.withLock(sheet.sheetId, () =>
      this.cashFlowSpreadsheet.addTransaction({
        ...sheet,
        ...entry,
        value: toSignedValue(type, entry.value),
      }),
    );
  }

  async transferBetweenBankAccounts(
    transfer: CashFlowTransferDTO,
    shouldReplace = false,
  ): Promise<string> {
    const sheet = await this.openSheet(transfer.phoneNumber);
    const { bankAccounts, transferCategory: category } =
      await this.cashFlowSpreadsheet.getLists(sheet);
    assertValid(
      category.trim(),
      "Transfer category is not configured in the spreadsheet",
      "Set the transfer category in 'DADOS Gerais + Plano de Contas' cell B17.",
    );
    assertBankAccount(transfer.from, bankAccounts, "Source");
    assertBankAccount(transfer.to, bankAccounts, "Destination");
    assertValid(
      transfer.from !== transfer.to,
      "Source and destination bank accounts cannot be the same",
      "The transfer must be between two different bank accounts.",
    );
    assertValid(
      Number.isFinite(transfer.value) &&
        transfer.value > 0 &&
        !Number.isNaN(transfer.date.getTime()),
      "Transfer amount and date must be valid",
    );
    await this.spreadsheets.withLock(sheet.sheetId, () =>
      this.cashFlowSpreadsheet.saveTransfer(
        { ...sheet, ...transfer, id: transfer.id ?? uuidv4(), category },
        shouldReplace,
      ),
    );
    return category;
  }

  async deleteTransfer(phoneNumber: string, id: string): Promise<void> {
    await this.deleteTransactions(phoneNumber, (transactions) => {
      const isDeleted = transactions.every((item) => item.transferId !== id);
      return isDeleted ? [] : getTransferPositions(transactions, id);
    });
  }

  async payBill(
    expense: CashFlowEntryDTO,
    paymentId: string,
  ): Promise<TransactionDTO> {
    assertEntry(expense);
    const sheet = await this.openSheet(expense.phoneNumber);
    const { bankAccounts, expenseCategories } =
      await this.cashFlowSpreadsheet.getLists(sheet);
    assertBankAccount(expense.bankAccount, bankAccounts, "Payment");
    assertValid(
      expenseCategories.includes(expense.category),
      "Expense category not found",
    );
    return this.spreadsheets.withLock(sheet.sheetId, () =>
      this.cashFlowSpreadsheet.addBillPayment({
        ...sheet,
        ...expense,
        paymentId,
      }),
    );
  }

  async getLists(phoneNumber: string): Promise<CashFlowListsDTO> {
    return this.cashFlowSpreadsheet.getLists(await this.openSheet(phoneNumber));
  }

  async getExpenseCategories(phoneNumber: string): Promise<string[]> {
    return (await this.getLists(phoneNumber)).expenseCategories;
  }

  async getEarningCategories(phoneNumber: string): Promise<string[]> {
    return (await this.getLists(phoneNumber)).earningCategories;
  }

  async getBankAccount(phoneNumber: string): Promise<string[]> {
    return (await this.getLists(phoneNumber)).bankAccounts;
  }

  async getBankAccountsStatus(
    phoneNumber: string,
    date = this.clock(),
  ): Promise<BankAccountStatusDTO[]> {
    return this.cashFlowSpreadsheet.getBankAccountsStatus(
      await this.openSheet(phoneNumber),
      date,
    );
  }

  async syncBankAccountBalance({
    currentBalance,
    ...entry
  }: CashFlowSyncBankAccountBalanceDTO): Promise<void> {
    const { phoneNumber, bankAccount } = entry;
    const [bankAccounts, statuses] = await Promise.all([
      this.getBankAccount(phoneNumber),
      this.getBankAccountsStatus(phoneNumber, entry.date),
    ]);
    assertBankAccount(bankAccount, bankAccounts, "Target");
    const accountStatus = statuses.find((s) => s.bankAccount === bankAccount);
    const difference = currentBalance - (accountStatus?.balance ?? 0);
    assertValid(
      difference !== 0,
      `Bank account "${bankAccount}" is already in sync`,
      `The spreadsheet balance matches the reported balance of ${currentBalance}. No adjustment needed.`,
    );
    await this.addTransaction({
      ...entry,
      value: Math.abs(difference),
      type:
        difference > 0
          ? CashFlowTransactionType.Earning
          : CashFlowTransactionType.Expense,
    });
  }

  async getCategoriesAndBankAccounts(
    phoneNumber: string,
  ): Promise<{ categories: string[]; bankAccounts: string[] }> {
    const { expenseCategories, earningCategories, bankAccounts } =
      await this.getLists(phoneNumber);
    const categories = [
      ...new Set([...expenseCategories, ...earningCategories]),
    ];
    return { categories, bankAccounts };
  }

  private async deleteTransactions(
    phoneNumber: string,
    select: (transactions: TransactionDTO[]) => number[],
  ): Promise<void> {
    const sheet = await this.openSheet(phoneNumber);
    await this.spreadsheets.withLock(sheet.sheetId, () =>
      this.cashFlowSpreadsheet.deleteTransactions(sheet, select),
    );
  }

  private async openSheet(phoneNumber: string): Promise<SheetConfigDTO> {
    const { idUser, accessToken } = await this.openGoogleAccount(
      phoneNumber,
      "User was not found",
    );
    const sheet = await this.spreadsheets.get(idUser);
    assertValid(
      sheet,
      "User does not have a financial planning spreadsheet configured",
      "Add a spreadsheet for this user first",
    );
    return { sheetId: sheet.idSheet, sheetAccessToken: accessToken };
  }

  private async openGoogleAccount(
    phoneNumber: string,
    missingUserMessage: string,
  ): Promise<{ idUser: string; accessToken: string }> {
    const user = await this.auth.getUserByPhoneNumber(phoneNumber);
    if (!user) throw new NotFoundException(missingUserMessage);
    await this.ensureSpreadsheetAccess(user);
    assertValid(user.googleCredential, "User is not connected to Google");
    return { idUser: user.id, accessToken: user.googleCredential.accessToken };
  }

  private async ensureSpreadsheetAccess(user: User): Promise<void> {
    const expirationDate = user.googleCredential?.expirationDate;
    if (expirationDate && expirationDate <= this.clock()) {
      await this.auth.refreshGoogleCredential(user);
    }
  }
}

function toSignedValue(type: CashFlowTransactionType, value: number): number {
  return type === CashFlowTransactionType.Expense
    ? -Math.abs(value)
    : Math.abs(value);
}

function getPositionsToRemove(
  transactions: TransactionDTO[],
  position: number,
): number[] {
  const { transferId, paymentId } = transactions[position];
  assertValid(!paymentId, "This transaction is linked to a bill payment");
  if (!transferId) return [position];
  return getTransferPositions(transactions, transferId);
}

function getTransferPositions(
  transactions: TransactionDTO[],
  id: string,
): number[] {
  const positions = transactions.flatMap((item, position) =>
    item.transferId === id ? [position] : [],
  );
  assertValid(positions.length === 2, "The transfer is missing a linked entry");
  return positions;
}

function assertUnchanged(
  current: TransactionDTO | undefined,
  expected: CashFlowUpdateTransactionDTO["current"],
): void {
  assertValid(
    current &&
      formatCashFlowDate(current.date) === formatCashFlowDate(expected.date) &&
      current.value === expected.value &&
      current.category === expected.category &&
      current.description === expected.description &&
      current.bankAccount === expected.bankAccount,
    "This transaction changed in the spreadsheet",
    "Reload the cash flow and try again",
  );
}

function assertEntry(entry: Omit<CashFlowEntryDTO, "phoneNumber">): void {
  assertValid(
    Number.isFinite(entry.value) && entry.value > 0,
    "Transaction value must be positive",
  );
  assertValid(
    !Number.isNaN(entry.date.getTime()),
    "Transaction date is invalid",
  );
  assertValid(
    entry.category.trim() &&
      entry.description.trim() &&
      entry.bankAccount.trim(),
    "Transaction category, description, and bank account are required",
  );
}

function assertBankAccount(
  name: string,
  bankAccounts: string[],
  label: string,
): void {
  assertValid(
    bankAccounts.includes(name),
    `${label} bank account "${name}" not found in the spreadsheet`,
    `Available accounts: ${bankAccounts.join(", ")}. Make sure the account name matches exactly.`,
  );
}
