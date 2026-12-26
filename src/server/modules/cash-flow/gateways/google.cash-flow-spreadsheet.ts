import { google, type sheets_v4 } from "googleapis";
import type { SaveSpreadsheetTransferDTO } from "~/contracts/http/cash-flow/cash-flow-transfer";
import {
  formatCashFlowDate,
  formatCashFlowSpreadsheetDate,
  getCashFlowMonth,
  parseCashFlowSpreadsheetDate,
} from "~/domain/cash-flow/cash-flow-date";
import { ValidationException } from "~/domain/shared/domain-errors";
import type {
  GoogleConfig,
  GoogleSheetsConfig,
} from "~/server/shared/config/config";
import {
  ServiceException,
  TooManyRequestsException,
} from "~/server/shared/errors/application-errors";
import type {
  AddEarningDTO,
  AddExpenseDTO,
  AddTransactionDTO,
  BankAccountStatusDTO,
  CashFlowDashboardDTO,
  CashFlowListsDTO,
  CashFlowSpreadsheetGateway,
  SheetConfigDTO,
  TransactionDTO,
} from "./cash-flow-spreadsheet";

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
const transferCategoryRow = 16;
const flowYearRow = 3;
const flowBalancesRow = 119;
const flowLastRow = 135;

export class GoogleCashFlowSpreadsheetGateway
  implements CashFlowSpreadsheetGateway
{
  constructor(
    private googleConfig: GoogleConfig,
    private googleSheetsConfig: GoogleSheetsConfig,
  ) {}

  async addTransaction(transaction: AddTransactionDTO): Promise<void> {
    return this.translateErrors(async () => {
      const sheetsService = this.getSheetsService(
        transaction.sheetId,
        transaction.sheetAccessToken,
      );
      const query = "Diário!A:G";
      const sheet = await sheetsService.spreadsheets.values.get({
        spreadsheetId: transaction.sheetId,
        range: query,
      });
      this.throwWrongSpreadsheetException(sheet.data.values);
      const nextLine = (sheet.data.values?.length ?? 0) + 1;
      const transactionDate = this.formatDate(transaction.date);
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

  async addExpense(expense: AddExpenseDTO): Promise<void> {
    expense.value = Math.abs(expense.value) * -1;
    await this.addTransaction(expense);
  }

  async addEarning(earning: AddEarningDTO): Promise<void> {
    earning.value = Math.abs(earning.value);
    await this.addTransaction(earning);
  }

  async deleteTransactions(
    sheetConfig: SheetConfigDTO,
    select: (transactions: TransactionDTO[]) => number[],
  ): Promise<void> {
    return this.translateErrors(async () => {
      const journal = await this.readJournal(sheetConfig);
      const positions = select(journal.transactions);
      if (positions.length === 0) return;
      if (positions.some((position) => !journal.transactions[position])) {
        throw new ValidationException(
          "The transaction could not be found",
          "Reload the cash flow and try again",
        );
      }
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
      await this.getSheetsService(
        sheetConfig.sheetId,
        sheetConfig.sheetAccessToken,
      ).spreadsheets.batchUpdate({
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
    return this.translateErrors(async () => {
      const journal = await this.readJournal(sheetConfig);
      const current = journal.transactions[position];
      if (!current) {
        throw new ValidationException(
          "The transaction could not be found",
          "Reload the cash flow and try again",
        );
      }
      await this.writeJournal(sheetConfig, journal.sheetId, journal.rowCount, [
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

  getSpreadsheetIdByUrl(url: string): string {
    if (!url.includes("docs.google.com/spreadsheets")) {
      throw new ValidationException(
        "Invalid url",
        "Please provide a valid Google Sheets URL",
      );
    }
    const split = url.split("/");
    const id = split[5];
    if (!id) {
      throw new ValidationException(
        "Invalid url",
        "Please provide a valid Google Sheets URL",
      );
    }
    return id;
  }

  async getAllTransactions(
    sheetConfig: SheetConfigDTO,
  ): Promise<TransactionDTO[]> {
    return this.translateErrors(async () => {
      const journal = await this.readJournal(sheetConfig);
      return this.toTransactions(journal);
    });
  }

  async saveTransfer(
    dto: SaveSpreadsheetTransferDTO,
    replace: boolean,
  ): Promise<void> {
    return this.translateErrors(async () => {
      const journal = await this.readJournal(dto);
      const existing = journal.transactions.filter(
        (item) => item.transferId === dto.id,
      );
      if ((replace || existing.length > 0) && existing.length !== 2) {
        throw new ValidationException("The linked transfer could not be found");
      }
      if (!replace && existing.length > 0) return;
      const common = {
        sheetId: dto.sheetId,
        date: dto.date,
        category: dto.category,
        description: dto.description,
        transferId: dto.id,
      };
      await this.writeJournal(dto, journal.sheetId, journal.rowCount, [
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
    dto: AddExpenseDTO & { paymentId: string },
  ): Promise<TransactionDTO> {
    return this.translateErrors(async () => {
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
      await this.writeJournal(dto, journal.sheetId, journal.rowCount, [
        { ...transaction, rowIndex: journal.nextRow },
      ]);
      return transaction;
    });
  }

  private async readJournal(config: SheetConfigDTO) {
    const result = await this.getSheetsService(
      config.sheetId,
      config.sheetAccessToken,
    ).spreadsheets.get({
      spreadsheetId: config.sheetId,
      ranges: [journalRange],
      fields:
        "sheets(properties(sheetId,gridProperties(rowCount)),data(startRow,rowData(values(formattedValue,note))))",
    });
    return this.parseJournal(config, result.data.sheets?.[0]);
  }

  private parseJournal(
    config: SheetConfigDTO,
    sheet: sheets_v4.Schema$Sheet | undefined,
  ) {
    const sheetId = sheet?.properties?.sheetId;
    if (sheetId === undefined || sheetId === null)
      throw new ValidationException("Journal sheet not found");
    const rowCount = sheet?.properties?.gridProperties?.rowCount;
    if (rowCount === undefined || rowCount === null)
      throw new ValidationException("Journal grid not found");
    const rows = sheet?.data?.[0]?.rowData ?? [];
    const transactions = rows.flatMap((row, rowIndex) => {
      const cells = row.values ?? [];
      if (
        rowIndex < 2 ||
        !cells[0]?.formattedValue ||
        !cells[2]?.formattedValue
      )
        return [];
      const note = cells[0]?.note ?? "";
      let transferId: string | undefined;
      let paymentId: string | undefined;
      if (note.startsWith("the-chatbot:transfer:"))
        transferId = note.slice("the-chatbot:transfer:".length);
      if (note.startsWith("the-chatbot:bill:"))
        paymentId = note.slice("the-chatbot:bill:".length);
      return [
        {
          sheetId: config.sheetId,
          rowIndex,
          note,
          transferId,
          paymentId,
          date: this.parseDate(cells[0].formattedValue),
          value: this.parseDouble(cells[2].formattedValue),
          category: cells[3]?.formattedValue ?? "",
          description: cells[4]?.formattedValue ?? "",
          bankAccount: cells[5]?.formattedValue ?? "",
        },
      ];
    });
    let nextRow = 2;
    rows.forEach((row, index) => {
      const cells = row.values ?? [];
      if (
        index >= 2 &&
        [0, 2, 3, 4, 5].some(
          (column) => cells[column]?.formattedValue || cells[column]?.note,
        )
      ) {
        nextRow = index + 1;
      }
    });
    return { sheetId, rowCount, transactions, nextRow };
  }

  private toTransactions(
    journal: ReturnType<typeof this.parseJournal>,
  ): TransactionDTO[] {
    return journal.transactions.map(
      ({ rowIndex, note, ...transaction }) => transaction,
    );
  }

  private async writeJournal(
    config: SheetConfigDTO,
    sheetId: number,
    rowCount: number,
    transactions: (TransactionDTO & { rowIndex: number; note?: string })[],
  ) {
    const requests: sheets_v4.Schema$Request[] = transactions.flatMap(
      (item) => {
        let note = item.note ?? "";
        if (item.transferId) note = `the-chatbot:transfer:${item.transferId}`;
        if (item.paymentId) note = `the-chatbot:bill:${item.paymentId}`;
        const date = new Date(`${formatCashFlowDate(item.date)}T00:00:00Z`);
        const serialDate = date.getTime() / 86400000 + 25569;
        return [
          {
            updateCells: {
              start: { sheetId, rowIndex: item.rowIndex, columnIndex: 1 },
              rows: [
                {
                  values: [
                    {
                      userEnteredValue: { numberValue: serialDate },
                      note,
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
        ];
      },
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
    await this.getSheetsService(
      config.sheetId,
      config.sheetAccessToken,
    ).spreadsheets.batchUpdate({
      spreadsheetId: config.sheetId,
      requestBody: { requests },
    });
  }

  async getLatestTransactions(
    sheetConfig: SheetConfigDTO,
    limit: number,
  ): Promise<TransactionDTO[]> {
    const transactions = await this.getAllTransactions(sheetConfig);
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

  async getLists(sheetConfig: SheetConfigDTO): Promise<CashFlowListsDTO> {
    return this.translateErrors(async () => {
      const sheets = await this.readSheets(sheetConfig, listRanges);
      return this.parseLists(sheets);
    });
  }

  async getBankAccountsStatus(
    sheetConfig: SheetConfigDTO,
    date = new Date(),
  ): Promise<BankAccountStatusDTO[]> {
    return this.translateErrors(async () => {
      const flowRanges = await this.getFlowRanges(sheetConfig, date);
      const sheets = await this.readSheets(sheetConfig, flowRanges);
      return this.parseBalances(sheets, date);
    });
  }

  async getDashboard(
    sheetConfig: SheetConfigDTO,
    date = new Date(),
  ): Promise<CashFlowDashboardDTO> {
    return this.translateErrors(async () => {
      const flowRanges = await this.getFlowRanges(sheetConfig, date);
      const sheets = await this.readSheets(sheetConfig, [
        journalRange,
        ...listRanges,
        ...flowRanges,
      ]);
      const journal = this.parseJournal(
        sheetConfig,
        this.findSheet(sheets, "Diário"),
      );
      const lists = this.parseLists(sheets);
      return {
        transactions: this.toTransactions(journal),
        bankAccounts: lists.bankAccounts,
        expenseCategories: lists.expenseCategories,
        earningCategories: lists.earningCategories,
        bankAccountStatuses: this.parseBalances(sheets, date),
      };
    });
  }

  private async readSheets(
    config: SheetConfigDTO,
    ranges: string[],
  ): Promise<sheets_v4.Schema$Sheet[]> {
    const result = await this.getSheetsService(
      config.sheetId,
      config.sheetAccessToken,
    ).spreadsheets.get({
      spreadsheetId: config.sheetId,
      ranges,
      fields:
        "sheets(properties(sheetId,title,gridProperties(rowCount)),data(startRow,startColumn,rowData(values(formattedValue,effectiveValue(numberValue),note))))",
      prettyPrint: false,
    });
    this.throwWrongSpreadsheetException(result.data.sheets);
    return result.data.sheets ?? [];
  }

  private async getFlowRanges(
    config: SheetConfigDTO,
    date: Date,
  ): Promise<string[]> {
    const { monthIndex } = getCashFlowMonth(date);
    const balanceColumn = "CEGIKMOQSUWY"[monthIndex];
    if (!balanceColumn) throw new ValidationException("Invalid date");
    const columnCount = balanceColumn.charCodeAt(0) - 64;
    const spreadsheet = await this.getSheetsService(
      config.sheetId,
      config.sheetAccessToken,
    ).spreadsheets.get({
      spreadsheetId: config.sheetId,
      fields: "sheets.properties(title,gridProperties(rowCount,columnCount))",
    });
    const ranges = (spreadsheet.data.sheets ?? []).flatMap(({ properties }) => {
      const title = properties?.title ?? "";
      const grid = properties?.gridProperties;
      const lastRow = Math.min(grid?.rowCount ?? 0, flowLastRow);
      if (
        !this.isFlowTitle(title) ||
        lastRow <= flowBalancesRow ||
        (grid?.columnCount ?? 0) < columnCount
      )
        return [];
      const quotedTitle = this.quoteSheetName(title);
      return [
        `${quotedTitle}!B${flowYearRow + 1}`,
        `${quotedTitle}!B${flowBalancesRow + 1}:${balanceColumn}${lastRow}`,
      ];
    });
    if (ranges.length === 0) {
      throw new ValidationException(
        "There is something wrong with your spreadsheet",
        "The cash flow sheet could not be found",
      );
    }
    return ranges;
  }

  private parseLists(sheets: sheets_v4.Schema$Sheet[]): CashFlowListsDTO {
    const sheet = this.findSheet(sheets, "DADOS Gerais + Plano de Contas");
    this.throwWrongSpreadsheetException(sheet);
    const blocks = sheet?.data ?? [];
    const getColumn = (startColumn: number) =>
      blocks
        .filter((block) => block.startColumn === startColumn)
        .flatMap((block) => block.rowData ?? [])
        .map((row) => row.values?.[0]?.formattedValue ?? "")
        .filter((item) => item.length > 0);
    const transferBlock = blocks.find(
      (block) =>
        block.startColumn === 1 && block.startRow === transferCategoryRow,
    );
    return {
      earningCategories: getColumn(1),
      expenseCategories: getColumn(3),
      bankAccounts: getColumn(5),
      transferCategory:
        transferBlock?.rowData?.[0]?.values?.[0]?.formattedValue ?? "",
    };
  }

  private parseBalances(
    sheets: sheets_v4.Schema$Sheet[],
    date: Date,
  ): BankAccountStatusDTO[] {
    const { year, monthIndex } = getCashFlowMonth(date);
    const getRows = (sheet: sheets_v4.Schema$Sheet, startRow: number) =>
      sheet.data?.find((block) => block.startRow === startRow)?.rowData ?? [];
    const flowSheet = sheets.find(
      (sheet) =>
        this.isFlowTitle(sheet.properties?.title ?? "") &&
        this.parseCell(getRows(sheet, flowYearRow)[0]?.values?.[0]) === year,
    );
    if (!flowSheet) {
      throw new ValidationException(
        "There is something wrong with your spreadsheet",
        `The cash flow sheet for ${year} could not be found`,
      );
    }
    return getRows(flowSheet, flowBalancesRow)
      .map((row) => ({
        bankAccount: (row.values?.[0]?.formattedValue ?? "").trim(),
        balance: this.parseCell(row.values?.[1 + monthIndex * 2]),
      }))
      .filter(
        (item) =>
          item.bankAccount.length > 0 &&
          Number.isFinite(item.balance) &&
          item.balance !== 0,
      );
  }

  private isFlowTitle(title: string): boolean {
    return /^Fluxo de Caixa(?: \d{4})?$/.test(title);
  }

  private findSheet(sheets: sheets_v4.Schema$Sheet[], title: string) {
    return sheets.find(
      (sheet) => sheet.properties?.title?.toLowerCase() === title.toLowerCase(),
    );
  }

  private async translateErrors<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (ex) {
      throw this.handleError(ex);
    }
  }

  private isRateLimitError(ex: unknown): boolean {
    const error = ex as
      | { status?: unknown; code?: unknown; message?: unknown }
      | undefined;
    const message = String(error?.message ?? "");
    return (
      [error?.status, error?.code].some((value) => Number(value) === 429) ||
      message.includes("Quota exceeded") ||
      message.includes("rateLimitExceeded") ||
      message.includes("RESOURCE_EXHAUSTED")
    );
  }

  private getSheetsService(sheetId: string, accessToken: string) {
    if (sheetId === this.googleSheetsConfig.testSheetId) {
      const { JWT } = google.auth;
      const authClient = new JWT({
        email: this.googleConfig.serviceAccountId,
        key: this.googleConfig.serviceAccountPrivateKey,
        scopes: ["https://www.googleapis.com/auth/spreadsheets"],
      });
      return google.sheets({ version: "v4", auth: authClient });
    }
    const oauth2Client = new google.auth.OAuth2();
    oauth2Client.setCredentials({ access_token: accessToken });
    return google.sheets({ version: "v4", auth: oauth2Client });
  }

  private throwWrongSpreadsheetException(data: unknown): void {
    if (!data) {
      throw new ValidationException(
        "There is something wrong with your spreadsheet",
        "Either you have the wrong spreadsheet or it's breaking the default patterns",
      );
    }
  }

  private isMissingAccessError(ex: unknown): boolean {
    const error = ex as { status?: unknown; code?: unknown } | undefined;
    return [error?.status, error?.code].some((value) =>
      [403, 404].includes(Number(value)),
    );
  }

  private handleError(ex: unknown): Error {
    if (ex instanceof ValidationException || ex instanceof ServiceException)
      return ex;
    if (this.isRateLimitError(ex)) {
      return new TooManyRequestsException(
        "Google is busy right now, try again in a minute",
        undefined,
        ex instanceof Error ? ex : undefined,
      );
    }
    if (this.isMissingAccessError(ex)) {
      return new ValidationException(
        "The Chatbot does not have access to your spreadsheet",
        "Open Cash flow in the web app, choose Connect spreadsheet and select the file to grant access",
      );
    }
    return new ServiceException(
      ex instanceof Error ? ex : undefined,
      "Spreadsheet service is not working at the moment.",
    );
  }

  private formatDate(date: Date): string {
    return formatCashFlowSpreadsheetDate(date);
  }

  private parseDate(value: string): Date {
    return parseCashFlowSpreadsheetDate(value);
  }

  private parseDouble(value: string): number {
    if (!value?.trim()) return 0;
    value = value.replace("R$ ", "").trim();
    if (!value) return 0;
    if (value.includes(",") && value.includes(".")) {
      if (value.lastIndexOf(",") > value.lastIndexOf(".")) {
        value = value.replace(/\./g, "").replace(",", ".");
      } else {
        value = value.replace(/,/g, "");
      }
    } else if (value.includes(",")) {
      value = value.replace(",", ".");
    }
    return parseFloat(value);
  }

  private parseCell(cell?: sheets_v4.Schema$CellData): number {
    return (
      cell?.effectiveValue?.numberValue ??
      this.parseDouble(cell?.formattedValue ?? "")
    );
  }

  private quoteSheetName(sheetName: string): string {
    return `'${sheetName.replace(/'/g, "''")}'`;
  }
}
