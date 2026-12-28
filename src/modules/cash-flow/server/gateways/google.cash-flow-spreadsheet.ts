import { auth, sheets, type sheets_v4 } from "@googleapis/sheets";
import type { CashFlowDashboardDTO } from "~/modules/cash-flow/domain/cash-flow-commands";
import { formatCashFlowSpreadsheetDate } from "~/modules/cash-flow/domain/cash-flow-date";
import type {
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowListsDTO,
  SaveSpreadsheetTransferDTO,
  SheetConfigDTO,
  TransactionDTO,
} from "~/modules/cash-flow/domain/cash-flow-transaction";
import {
  assertSpreadsheet,
  findSheet,
  getBalanceColumn,
  getFlowRanges,
  type Journal,
  type JournalRow,
  parseBalances,
  parseJournal,
  parseLists,
  toJournalNote,
  toSerialDate,
  toTransactions,
} from "~/modules/cash-flow/server/utils/google-sheet-rows";
import type {
  GoogleConfig,
  GoogleSheetsConfig,
} from "~/server/shared/config/config";
import {
  ServiceException,
  TooManyRequestsException,
} from "~/server/shared/errors/application-errors";
import {
  assertValid,
  ValidationException,
} from "~/shared/domain/domain-errors";
import type { CashFlowSpreadsheetGateway } from "./cash-flow-spreadsheet";

const journalRange = "Diário!B:G";
const listRanges = [
  "D9:D12",
  "D15:D26",
  "D29:D35",
  "D38:D44",
  "D47:D58",
  "D61:D65",
  "D68:D80",
  "B9:B14",
  "B17:B19",
  "B22:B23",
  "F9:F24",
].map((range) => `'DADOS Gerais + Plano de Contas'!${range}`);

export class GoogleCashFlowSpreadsheetGateway
  implements CashFlowSpreadsheetGateway
{
  constructor(
    private readonly googleConfig: GoogleConfig,
    private readonly googleSheetsConfig: GoogleSheetsConfig,
  ) {}

  async addTransaction(transaction: AddTransactionDTO): Promise<void> {
    return translateErrors(async () => {
      const sheetsService = this.getSheetsService(transaction);
      const query = "Diário!A:G";
      const sheet = await sheetsService.spreadsheets.values.get({
        spreadsheetId: transaction.sheetId,
        range: query,
      });
      assertSpreadsheet(sheet.data.values);
      const nextLine = sheet.data.values.length + 1;
      const transactionDate = formatCashFlowSpreadsheetDate(transaction.date);
      const transactionValue = transaction.value.toString().replace(".", ",");
      await sheetsService.spreadsheets.values.batchUpdate({
        spreadsheetId: transaction.sheetId,
        requestBody: {
          data: [
            { values: [[transactionDate]], range: `Diário!B${nextLine}` },
            {
              values: [
                [
                  transactionValue,
                  transaction.category,
                  transaction.description,
                  transaction.bankAccount,
                ],
              ],
              range: `Diário!D${nextLine}:G${nextLine}`,
            },
          ],
          valueInputOption: "USER_ENTERED",
        },
      });
    });
  }

  async deleteTransactions(
    sheetConfig: SheetConfigDTO,
    select: (transactions: TransactionDTO[]) => number[],
  ): Promise<void> {
    return translateErrors(async () => {
      const journal = await this.readJournal(sheetConfig);
      const positions = select(journal.transactions);
      if (positions.length === 0) return;
      assertValid(
        positions.every((position) => journal.transactions[position]),
        "The transaction could not be found",
        "Reload the cash flow and try again",
      );
      const journalColumns = [
        { startColumnIndex: 1, endColumnIndex: 2 },
        { startColumnIndex: 3, endColumnIndex: 7 },
      ];
      const requests: sheets_v4.Schema$Request[] = positions
        .map((position) => journal.transactions[position].rowIndex)
        .sort((first, second) => second - first)
        .flatMap((rowIndex, removedCount) => {
          const lastRowIndex = journal.nextRow - 1 - removedCount;
          const clear = journalColumns.map((columns) => ({
            updateCells: {
              range: {
                sheetId: journal.sheetId,
                startRowIndex: lastRowIndex,
                endRowIndex: lastRowIndex + 1,
                ...columns,
              },
              fields: "userEnteredValue,note",
            },
          }));
          if (rowIndex === lastRowIndex) return clear;
          const shift = journalColumns.map((columns) => ({
            copyPaste: {
              source: {
                sheetId: journal.sheetId,
                startRowIndex: rowIndex + 1,
                endRowIndex: lastRowIndex + 1,
                ...columns,
              },
              destination: {
                sheetId: journal.sheetId,
                startRowIndex: rowIndex,
                endRowIndex: lastRowIndex,
                ...columns,
              },
              pasteType: "PASTE_NORMAL",
            },
          }));
          return [...shift, ...clear];
        });
      await this.getSheetsService(sheetConfig).spreadsheets.batchUpdate({
        spreadsheetId: sheetConfig.sheetId,
        requestBody: { requests },
      });
    });
  }

  async updateTransaction(
    sheetConfig: SheetConfigDTO,
    position: number,
    change: (current: TransactionDTO) => TransactionDTO,
  ): Promise<void> {
    return translateErrors(async () => {
      const journal = await this.readJournal(sheetConfig);
      const current = journal.transactions[position];
      assertValid(
        current,
        "The transaction could not be found",
        "Reload the cash flow and try again",
      );
      await this.writeJournal(sheetConfig, journal, [
        {
          ...change(current),
          transferId: current.transferId,
          paymentId: current.paymentId,
          note: current.note,
          rowIndex: current.rowIndex,
        },
      ]);
    });
  }

  async getAllTransactions(
    sheetConfig: SheetConfigDTO,
  ): Promise<TransactionDTO[]> {
    return translateErrors(async () => {
      return toTransactions(await this.readJournal(sheetConfig));
    });
  }

  async saveTransfer(
    dto: SaveSpreadsheetTransferDTO,
    shouldReplace: boolean,
  ): Promise<void> {
    return translateErrors(async () => {
      const journal = await this.readJournal(dto);
      const existing = journal.transactions.filter(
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
        date: dto.date,
        category: dto.category,
        description: dto.description,
        transferId: dto.id,
      };
      await this.writeJournal(dto, journal, [
        {
          ...common,
          value: -dto.value,
          bankAccount: dto.from,
          rowIndex: existing[0]?.rowIndex ?? journal.nextRow,
        },
        {
          ...common,
          value: dto.value,
          bankAccount: dto.to,
          rowIndex: existing[1]?.rowIndex ?? journal.nextRow + 1,
        },
      ]);
    });
  }

  async addBillPayment(
    dto: AddTransactionDTO & { paymentId: string },
  ): Promise<TransactionDTO> {
    return translateErrors(async () => {
      const journal = await this.readJournal(dto);
      const existing = journal.transactions.find(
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
      await this.writeJournal(dto, journal, [
        { ...transaction, rowIndex: journal.nextRow },
      ]);
      return transaction;
    });
  }

  async getLists(sheetConfig: SheetConfigDTO): Promise<CashFlowListsDTO> {
    return translateErrors(async () => {
      return parseLists(await this.readSheets(sheetConfig, listRanges));
    });
  }

  async getBankAccountsStatus(
    sheetConfig: SheetConfigDTO,
    date: Date,
  ): Promise<BankAccountStatusDTO[]> {
    return translateErrors(async () => {
      const flowRanges = await this.getFlowRanges(sheetConfig, date);
      const sheets = await this.readSheets(sheetConfig, flowRanges);
      return parseBalances(sheets, date);
    });
  }

  async getDashboard(
    sheetConfig: SheetConfigDTO,
    date: Date,
  ): Promise<CashFlowDashboardDTO> {
    return translateErrors(async () => {
      const flowRanges = await this.getFlowRanges(sheetConfig, date);
      const sheets = await this.readSheets(sheetConfig, [
        journalRange,
        ...listRanges,
        ...flowRanges,
      ]);
      const journal = parseJournal(
        sheetConfig.sheetId,
        findSheet(sheets, "Diário"),
      );
      const lists = parseLists(sheets);
      return {
        transactions: toTransactions(journal),
        bankAccounts: lists.bankAccounts,
        expenseCategories: lists.expenseCategories,
        earningCategories: lists.earningCategories,
        bankAccountStatuses: parseBalances(sheets, date),
      };
    });
  }

  private async readJournal(config: SheetConfigDTO): Promise<Journal> {
    const result = await this.getSheetsService(config).spreadsheets.get({
      spreadsheetId: config.sheetId,
      ranges: [journalRange],
      fields:
        "sheets(properties(sheetId,gridProperties(rowCount)),data(startRow,rowData(values(formattedValue,note))))",
    });
    return parseJournal(config.sheetId, result.data.sheets?.[0]);
  }

  private async writeJournal(
    config: SheetConfigDTO,
    { sheetId, rowCount }: Journal,
    transactions: JournalRow[],
  ): Promise<void> {
    const requests: sheets_v4.Schema$Request[] = transactions.flatMap(
      (item) => [
        {
          updateCells: {
            start: { sheetId, rowIndex: item.rowIndex, columnIndex: 1 },
            rows: [
              {
                values: [
                  {
                    userEnteredValue: { numberValue: toSerialDate(item.date) },
                    note: toJournalNote(item),
                    userEnteredFormat: {
                      numberFormat: { type: "DATE", pattern: "dd/mm/yyyy" },
                    },
                  },
                ],
              },
            ],
            fields: "userEnteredValue,note,userEnteredFormat.numberFormat",
          },
        },
        {
          updateCells: {
            start: { sheetId, rowIndex: item.rowIndex, columnIndex: 3 },
            rows: [
              {
                values: [
                  { userEnteredValue: { numberValue: item.value } },
                  ...[item.category, item.description, item.bankAccount].map(
                    (stringValue) => ({ userEnteredValue: { stringValue } }),
                  ),
                ],
              },
            ],
            fields: "userEnteredValue",
          },
        },
      ],
    );
    const requiredRows = Math.max(
      rowCount,
      ...transactions.map((item) => item.rowIndex + 1),
    );
    if (requiredRows > rowCount) {
      requests.unshift({
        appendDimension: {
          sheetId,
          dimension: "ROWS",
          length: requiredRows - rowCount,
        },
      });
    }
    await this.getSheetsService(config).spreadsheets.batchUpdate({
      spreadsheetId: config.sheetId,
      requestBody: { requests },
    });
  }

  private async readSheets(
    config: SheetConfigDTO,
    ranges: string[],
  ): Promise<sheets_v4.Schema$Sheet[]> {
    const result = await this.getSheetsService(config).spreadsheets.get({
      spreadsheetId: config.sheetId,
      ranges,
      fields:
        "sheets(properties(sheetId,title,gridProperties(rowCount)),data(startRow,startColumn,rowData(values(formattedValue,effectiveValue(numberValue),note))))",
      prettyPrint: false,
    });
    assertSpreadsheet(result.data.sheets);
    return result.data.sheets;
  }

  private async getFlowRanges(
    config: SheetConfigDTO,
    date: Date,
  ): Promise<string[]> {
    const balanceColumn = getBalanceColumn(date);
    const spreadsheet = await this.getSheetsService(config).spreadsheets.get({
      spreadsheetId: config.sheetId,
      fields: "sheets.properties(title,gridProperties(rowCount,columnCount))",
    });
    return getFlowRanges(spreadsheet.data.sheets ?? [], balanceColumn);
  }

  private getSheetsService({ sheetId, sheetAccessToken }: SheetConfigDTO) {
    if (sheetId === this.googleSheetsConfig.testSheetId) {
      const { JWT } = auth;
      const authClient = new JWT({
        email: this.googleConfig.serviceAccountId,
        key: this.googleConfig.serviceAccountPrivateKey,
        scopes: ["https://www.googleapis.com/auth/spreadsheets"],
      });
      return sheets({ version: "v4", auth: authClient });
    }
    const oauth2Client = new auth.OAuth2();
    oauth2Client.setCredentials({ access_token: sheetAccessToken });
    return sheets({ version: "v4", auth: oauth2Client });
  }
}

async function translateErrors<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (ex) {
    throw toSpreadsheetError(ex);
  }
}

function toSpreadsheetError(ex: unknown): Error {
  if (ex instanceof ValidationException || ex instanceof ServiceException)
    return ex;
  const cause = ex instanceof Error ? ex : undefined;
  if (isRateLimitError(ex)) {
    return new TooManyRequestsException(
      "Google is busy right now, try again in a minute",
      undefined,
      cause,
    );
  }
  if (hasStatus(ex, 403, 404)) {
    return new ValidationException(
      "The Chatbot does not have access to your spreadsheet",
      "Open Cash flow in the web app, choose Connect spreadsheet and select the file to grant access",
    );
  }
  return new ServiceException(
    cause,
    "Spreadsheet service is not working at the moment.",
  );
}

function isRateLimitError(ex: unknown): boolean {
  const message = String(
    (ex as { message?: unknown } | undefined)?.message ?? "",
  );
  return (
    hasStatus(ex, 429) ||
    message.includes("Quota exceeded") ||
    message.includes("rateLimitExceeded") ||
    message.includes("RESOURCE_EXHAUSTED")
  );
}

function hasStatus(ex: unknown, ...statuses: number[]): boolean {
  const error = ex as { status?: unknown; code?: unknown } | undefined;
  return [error?.status, error?.code].some((value) =>
    statuses.includes(Number(value)),
  );
}
