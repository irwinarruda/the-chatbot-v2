import type { sheets_v4 } from "@googleapis/sheets";
import { describe, expect, test } from "vitest";
import {
  parseJournal,
  toJournalNote,
  toSerialDate,
  toTransactions,
} from "~/modules/cash-flow/server/utils/google-sheet-rows";
import { ValidationException } from "~/shared/domain/domain-errors";

function row(date?: string, value?: string, note?: string) {
  return {
    values: [
      { formattedValue: date, note },
      { formattedValue: "Friday" },
      { formattedValue: value },
      { formattedValue: "Delivery" },
      { formattedValue: "Pizza" },
      { formattedValue: "NuConta" },
    ],
  };
}

function journal(...rows: sheets_v4.Schema$RowData[]) {
  return parseJournal("spreadsheet", {
    properties: { sheetId: 0, gridProperties: { rowCount: 1000 } },
    data: [{ rowData: [row("Data", "Valor"), row("Data", "Valor"), ...rows] }],
  });
}

describe("Google Sheets journal rows", () => {
  test.each([
    ["-20", -20],
    ["100,25", 100.25],
    ["12.5", 12.5],
    ["1.234,56", 1234.56],
    ["-1.234.567,89", -1234567.89],
    ["1,234.56", 1234.56],
    ["R$ 10,00", 10],
    ["-R$ 10,00", -10],
    ["R$ -5,5", -5.5],
    [" 7 ", 7],
    [" ", 0],
    ["R$ ", 0],
    ["abc", Number.NaN],
  ])("reads the amount %j as %d", (text, value) => {
    expect(journal(row("04/09/2026", text)).transactions[0].value).toBe(value);
  });

  test("reads each row with its day, its place and what it is linked to", () => {
    const { transactions } = journal(
      row("04/09/2026", "-20", "the-chatbot:transfer:a"),
      row(undefined, "-20"),
      row("31/12/2026", "-30", "the-chatbot:bill:b"),
      row("01/01/2027", "40", "User note"),
    );

    expect(
      transactions.map((item) => [
        item.rowIndex,
        item.date.toISOString(),
        item.transferId,
        item.paymentId,
      ]),
    ).toEqual([
      [2, "2026-09-04T12:00:00.000Z", "a", undefined],
      [4, "2026-12-31T12:00:00.000Z", undefined, "b"],
      [5, "2027-01-01T12:00:00.000Z", undefined, undefined],
    ]);
    expect(transactions.map(toJournalNote)).toEqual([
      "the-chatbot:transfer:a",
      "the-chatbot:bill:b",
      "User note",
    ]);
  });

  test("hands out transactions without what only the sheet knows", () => {
    expect(
      toTransactions(journal(row("04/09/2026", "-20", "User note"))),
    ).toEqual([
      {
        sheetId: "spreadsheet",
        date: new Date("2026-09-04T12:00:00.000Z"),
        value: -20,
        category: "Delivery",
        description: "Pizza",
        bankAccount: "NuConta",
      },
    ]);
  });

  test("writes below the last row that has anything typed in it", () => {
    expect(journal().nextRow).toBe(2);
    expect(journal(row("04/09/2026", "-20"), {}, {}).nextRow).toBe(3);
    expect(journal({}, { values: [{ note: "User note" }] }, {}).nextRow).toBe(
      4,
    );
    expect(
      journal({ values: [{}, { formattedValue: "Friday" }] }).nextRow,
    ).toBe(2);
  });

  test("writes the calendar day of Sao Paulo as a sheet date", () => {
    expect(toSerialDate(new Date("2026-09-04T12:00:00Z"))).toBe(46269);
    expect(toSerialDate(new Date("2026-09-05T02:59:59Z"))).toBe(46269);
    expect(toSerialDate(new Date("2026-09-05T03:00:00Z"))).toBe(46270);
  });

  test("refuses a spreadsheet without a journal", () => {
    expect(() => parseJournal("spreadsheet")).toThrow(ValidationException);
    expect(() =>
      parseJournal("spreadsheet", { properties: { sheetId: 42 } }),
    ).toThrow("Journal grid not found");
  });
});
