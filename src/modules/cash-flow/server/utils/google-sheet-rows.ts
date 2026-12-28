import type { sheets_v4 } from "@googleapis/sheets";
import {
  formatCashFlowDate,
  getCashFlowMonth,
  parseCashFlowSpreadsheetDate,
} from "~/modules/cash-flow/domain/cash-flow-date";
import type {
  BankAccountStatusDTO,
  CashFlowListsDTO,
  TransactionDTO,
} from "~/modules/cash-flow/domain/cash-flow-transaction";
import { assertValid } from "~/shared/domain/domain-errors";

const transferNote = "the-chatbot:transfer:";
const billNote = "the-chatbot:bill:";
const journalFirstRow = 2;
const journalInputColumns = [0, 2, 3, 4, 5];
const transferCategoryRow = 16;
const flowYearRow = 3;
const flowBalancesRow = 119;
const flowLastRow = 135;
const dayMs = 86_400_000;
const unixEpochSerialDate = 25569;

export interface JournalRow extends TransactionDTO {
  rowIndex: number;
  note?: string;
}

export interface Journal {
  sheetId: number;
  rowCount: number;
  nextRow: number;
  transactions: JournalRow[];
}

export function assertSpreadsheet(data: unknown): asserts data {
  assertValid(
    data,
    "There is something wrong with your spreadsheet",
    "Either you have the wrong spreadsheet or it's breaking the default patterns",
  );
}

export function findSheet(sheets: sheets_v4.Schema$Sheet[], title: string) {
  return sheets.find(
    (sheet) => sheet.properties?.title?.toLowerCase() === title.toLowerCase(),
  );
}

export function parseJournal(
  spreadsheetId: string,
  sheet?: sheets_v4.Schema$Sheet,
): Journal {
  const sheetId = sheet?.properties?.sheetId;
  assertValid(typeof sheetId === "number", "Journal sheet not found");
  const rowCount = sheet?.properties?.gridProperties?.rowCount;
  assertValid(typeof rowCount === "number", "Journal grid not found");
  const rows = sheet?.data?.[0]?.rowData ?? [];
  const transactions = rows.flatMap(({ values: cells = [] }, rowIndex) => {
    const date = cells[0]?.formattedValue;
    const value = cells[2]?.formattedValue;
    if (rowIndex < journalFirstRow || !date || !value) return [];
    const note = cells[0].note ?? "";
    return [
      {
        sheetId: spreadsheetId,
        rowIndex,
        note,
        transferId: parseLink(note, transferNote),
        paymentId: parseLink(note, billNote),
        date: parseCashFlowSpreadsheetDate(date),
        value: parseNumber(value),
        category: cells[3]?.formattedValue ?? "",
        description: cells[4]?.formattedValue ?? "",
        bankAccount: cells[5]?.formattedValue ?? "",
      },
    ];
  });
  const lastRow = rows.findLastIndex(({ values: cells = [] }) =>
    journalInputColumns.some(
      (column) => cells[column]?.formattedValue || cells[column]?.note,
    ),
  );
  const nextRow = Math.max(journalFirstRow, lastRow + 1);
  return { sheetId, rowCount, nextRow, transactions };
}

export function toTransactions(journal: Journal): TransactionDTO[] {
  return journal.transactions.map(
    ({ rowIndex, note, ...transaction }) => transaction,
  );
}

export function toJournalNote({ paymentId, transferId, note }: JournalRow) {
  if (paymentId) return `${billNote}${paymentId}`;
  if (transferId) return `${transferNote}${transferId}`;
  return note ?? "";
}

export function toSerialDate(date: Date): number {
  const midnight = Date.parse(`${formatCashFlowDate(date)}T00:00:00Z`);
  return midnight / dayMs + unixEpochSerialDate;
}

export function parseLists(sheets: sheets_v4.Schema$Sheet[]): CashFlowListsDTO {
  const sheet = findSheet(sheets, "DADOS Gerais + Plano de Contas");
  assertSpreadsheet(sheet);
  const blocks = sheet.data ?? [];
  const transferBlock = blocks.find(
    (block) =>
      block.startColumn === 1 && block.startRow === transferCategoryRow,
  );
  return {
    earningCategories: getColumnItems(blocks, 1),
    expenseCategories: getColumnItems(blocks, 3),
    bankAccounts: getColumnItems(blocks, 5),
    transferCategory:
      transferBlock?.rowData?.[0]?.values?.[0]?.formattedValue ?? "",
  };
}

export function getBalanceColumn(date: Date): string {
  const balanceColumn = "CEGIKMOQSUWY"[getCashFlowMonth(date).monthIndex];
  assertValid(balanceColumn, "Invalid date");
  return balanceColumn;
}

export function getFlowRanges(
  sheets: sheets_v4.Schema$Sheet[],
  balanceColumn: string,
): string[] {
  const columnCount = balanceColumn.charCodeAt(0) - 64;
  const ranges = sheets.flatMap(({ properties }) => {
    const title = properties?.title ?? "";
    const grid = properties?.gridProperties;
    const lastRow = Math.min(grid?.rowCount ?? 0, flowLastRow);
    if (
      !isFlowTitle(title) ||
      lastRow <= flowBalancesRow ||
      (grid?.columnCount ?? 0) < columnCount
    )
      return [];
    const quotedTitle = quoteSheetName(title);
    return [
      `${quotedTitle}!B${flowYearRow + 1}`,
      `${quotedTitle}!B${flowBalancesRow + 1}:${balanceColumn}${lastRow}`,
    ];
  });
  assertValid(
    ranges.length > 0,
    "There is something wrong with your spreadsheet",
    "The cash flow sheet could not be found",
  );
  return ranges;
}

export function parseBalances(
  sheets: sheets_v4.Schema$Sheet[],
  date: Date,
): BankAccountStatusDTO[] {
  const { year, monthIndex } = getCashFlowMonth(date);
  const flowSheet = sheets.find(
    (sheet) =>
      isFlowTitle(sheet.properties?.title ?? "") &&
      parseCell(getRows(sheet, flowYearRow)[0]?.values?.[0]) === year,
  );
  assertValid(
    flowSheet,
    "There is something wrong with your spreadsheet",
    `The cash flow sheet for ${year} could not be found`,
  );
  return getRows(flowSheet, flowBalancesRow)
    .map((row) => ({
      bankAccount: (row.values?.[0]?.formattedValue ?? "").trim(),
      balance: parseCell(row.values?.[1 + monthIndex * 2]),
    }))
    .filter(
      (item) =>
        item.bankAccount.length > 0 &&
        Number.isFinite(item.balance) &&
        item.balance !== 0,
    );
}

function parseLink(note: string, prefix: string): string | undefined {
  return note.startsWith(prefix) ? note.slice(prefix.length) : undefined;
}

function parseCell(cell?: sheets_v4.Schema$CellData): number {
  return (
    cell?.effectiveValue?.numberValue ?? parseNumber(cell?.formattedValue ?? "")
  );
}

function parseNumber(text: string): number {
  const value = text.replace("R$ ", "").trim();
  if (!value) return 0;
  const isCommaDecimal = value.lastIndexOf(",") > value.lastIndexOf(".");
  return parseFloat(
    isCommaDecimal
      ? value.replace(/\./g, "").replace(",", ".")
      : value.replace(/,/g, ""),
  );
}

function getColumnItems(
  blocks: sheets_v4.Schema$GridData[],
  startColumn: number,
): string[] {
  return blocks
    .filter((block) => block.startColumn === startColumn)
    .flatMap((block) => block.rowData ?? [])
    .map((row) => row.values?.[0]?.formattedValue ?? "")
    .filter((item) => item.length > 0);
}

function getRows(sheet: sheets_v4.Schema$Sheet, startRow: number) {
  return (
    sheet.data?.find((block) => block.startRow === startRow)?.rowData ?? []
  );
}

function isFlowTitle(title: string): boolean {
  return /^Fluxo de Caixa(?: \d{4})?$/.test(title);
}

function quoteSheetName(sheetName: string): string {
  return `'${sheetName.replace(/'/g, "''")}'`;
}
