import { sheets, type sheets_v4 } from "@googleapis/sheets";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { SaveSpreadsheetTransferDTO } from "~/contracts/http/cash-flow/cash-flow-transfer";
import { ValidationException } from "~/domain/shared/domain-errors";
import type { TransactionDTO } from "~/server/modules/cash-flow/gateways/cash-flow-spreadsheet";
import { GoogleCashFlowSpreadsheetGateway } from "~/server/modules/cash-flow/gateways/google.cash-flow-spreadsheet";
import {
  ServiceException,
  TooManyRequestsException,
} from "~/server/shared/errors/application-errors";
import { orquestrator } from "~/tests/support/orchestrator";

vi.mock("@googleapis/sheets", { spy: true });

const transfer: SaveSpreadsheetTransferDTO = {
  sheetId: "local-protocol-fixture",
  sheetAccessToken: "test-only",
  id: "a5337eac-71f5-4cce-9a4e-f2e4a95d789f",
  from: "NuConta",
  to: "Caju",
  value: 100.25,
  date: new Date("2026-09-04T12:00:00Z"),
  category: "Transferência",
  description: "",
};

function row(account: string, value: string, note: string) {
  return {
    values: [
      { formattedValue: "04/09/2026", note },
      { formattedValue: "Friday" },
      { formattedValue: value },
      { formattedValue: "Transferência" },
      { formattedValue: "" },
      { formattedValue: account },
    ],
  };
}

function setup(rows: sheets_v4.Schema$RowData[] = [], rowCount = 1000) {
  const get = vi.fn(
    async (
      _request: sheets_v4.Params$Resource$Spreadsheets$Get,
    ): Promise<{ data: sheets_v4.Schema$Spreadsheet }> => ({
      data: {
        sheets: [
          {
            properties: { sheetId: 42, gridProperties: { rowCount } },
            data: [{ rowData: [{}, {}, ...rows] }],
          },
        ],
      },
    }),
  );
  const batchUpdate = vi.fn(
    async (request: sheets_v4.Params$Resource$Spreadsheets$Batchupdate) => {
      let nextRowCount = rowCount;
      for (const item of request.requestBody?.requests ?? []) {
        if (item.appendDimension?.dimension === "ROWS") {
          nextRowCount += item.appendDimension.length ?? 0;
        }
        const startRow = item.updateCells?.start?.rowIndex;
        if (
          startRow !== undefined &&
          startRow !== null &&
          startRow + (item.updateCells?.rows?.length ?? 0) > nextRowCount
        ) {
          throw new Error("Write exceeds the journal grid");
        }
      }
      rowCount = nextRowCount;
      return { data: {} };
    },
  );
  vi.mocked(sheets).mockReturnValue({
    spreadsheets: { get, batchUpdate },
  } as unknown as sheets_v4.Sheets);
  const gateway = new GoogleCashFlowSpreadsheetGateway(
    orquestrator.googleConfig,
    orquestrator.googleSheetsConfig,
  );
  return { gateway, get, batchUpdate };
}

afterEach(() => vi.restoreAllMocks());

describe("Google Sheets linked writes", () => {
  test.each([0, 1, 2])(
    "creates both transfer entries with %i journal rows remaining",
    async (remainingRows) => {
      const { gateway, get, batchUpdate } = setup(
        [row("NuConta", "-20", "")],
        3 + remainingRows,
      );
      await gateway.saveTransfer(transfer, false);
      expect(get).toHaveBeenCalledWith(
        expect.objectContaining({
          fields: expect.stringContaining("gridProperties(rowCount)"),
        }),
      );
      expect(batchUpdate).toHaveBeenCalledOnce();
      const requests = batchUpdate.mock.calls[0][0].requestBody?.requests ?? [];
      const expansion = requests.filter((item) => item.appendDimension);
      if (remainingRows < 2) {
        expect(expansion).toEqual([
          {
            appendDimension: {
              sheetId: 42,
              dimension: "ROWS",
              length: 2 - remainingRows,
            },
          },
        ]);
        expect(requests[0]).toEqual(expansion[0]);
      } else {
        expect(expansion).toEqual([]);
      }
      expect(
        requests
          .filter((item) => item.updateCells)
          .map((item) => item.updateCells?.start?.rowIndex),
      ).toEqual([3, 3, 4, 4]);
    },
  );

  test("rewrites an edited row in place and keeps the user's note", async () => {
    const { gateway, batchUpdate } = setup(
      [row("NuConta", "-20", "User note"), row("NuConta", "-30", "")],
      6,
    );
    await gateway.updateTransaction(transfer, 0, () => ({
      sheetId: transfer.sheetId,
      date: new Date("2026-09-10T12:00:00Z"),
      value: 45.5,
      category: "Salário",
      description: "Bonus",
      bankAccount: "Caju",
    }));
    expect(batchUpdate).toHaveBeenCalledOnce();
    const requests = batchUpdate.mock.calls[0][0].requestBody?.requests ?? [];
    expect(requests.map((item) => item.updateCells?.start)).toEqual([
      { sheetId: 42, rowIndex: 2, columnIndex: 1 },
      { sheetId: 42, rowIndex: 2, columnIndex: 3 },
    ]);
    expect(requests[0].updateCells?.rows?.[0].values?.[0].note).toBe(
      "User note",
    );
    expect(
      requests[1].updateCells?.rows?.[0].values?.map(
        (cell) =>
          cell.userEnteredValue?.numberValue ??
          cell.userEnteredValue?.stringValue,
      ),
    ).toEqual([45.5, "Salário", "Bonus", "Caju"]);
    await expect(
      gateway.updateTransaction(transfer, 5, (current) => current),
    ).rejects.toThrow(ValidationException);
  });

  test("checks an edit against the same read that finds the row, and writes nothing when the check fails", async () => {
    const { gateway, get, batchUpdate } = setup(
      [row("NuConta", "-20", ""), row("NuConta", "-30", "")],
      6,
    );
    const change = vi.fn((_current: TransactionDTO): TransactionDTO => {
      throw new ValidationException("This transaction changed");
    });
    await expect(
      gateway.updateTransaction(transfer, 1, change),
    ).rejects.toThrow("This transaction changed");
    expect(change.mock.calls[0][0]).toMatchObject({ value: -30 });
    expect(get).toHaveBeenCalledOnce();
    expect(batchUpdate).not.toHaveBeenCalled();
  });

  test("keeps the bill link when a bill payment row is edited", async () => {
    const { gateway, batchUpdate } = setup(
      [row("NuConta", "-120,25", "the-chatbot:bill:bill-id:2026-09")],
      6,
    );
    await gateway.updateTransaction(transfer, 0, () => ({
      sheetId: transfer.sheetId,
      date: transfer.date,
      value: -130,
      category: "Internet",
      description: "Home internet",
      bankAccount: "NuConta",
    }));
    const requests = batchUpdate.mock.calls[0][0].requestBody?.requests ?? [];
    expect(requests[0].updateCells?.rows?.[0].values?.[0].note).toBe(
      "the-chatbot:bill:bill-id:2026-09",
    );
  });

  test("records a bill payment when the journal is full", async () => {
    const { gateway, batchUpdate } = setup([row("NuConta", "-20", "")], 3);
    const payment = await gateway.addBillPayment({
      ...transfer,
      bankAccount: "NuConta",
      paymentId: "bill-id:2026-09",
    });
    expect(payment.value).toBe(-100.25);
    expect(batchUpdate).toHaveBeenCalledOnce();
    const requests = batchUpdate.mock.calls[0][0].requestBody?.requests ?? [];
    expect(requests).toHaveLength(3);
    expect(requests[0]).toEqual({
      appendDimension: { sheetId: 42, dimension: "ROWS", length: 1 },
    });
    expect(requests[1].updateCells?.start?.rowIndex).toBe(3);
    expect(requests[2].updateCells?.start?.rowIndex).toBe(3);
  });

  test("creates debit, credit, and link notes together in one batch while preserving formula columns", async () => {
    const { gateway, batchUpdate } = setup();
    await gateway.saveTransfer(transfer, false);
    expect(batchUpdate).toHaveBeenCalledOnce();
    const requests = batchUpdate.mock.calls[0][0].requestBody?.requests ?? [];
    expect(requests).toHaveLength(4);
    expect(
      requests.map((item) => item.updateCells?.start?.columnIndex),
    ).toEqual([1, 3, 1, 3]);
    expect(requests[0].updateCells?.rows?.[0].values?.[0].note).toBe(
      `the-chatbot:transfer:${transfer.id}`,
    );
    expect(requests[2].updateCells?.rows?.[0].values?.[0].note).toBe(
      `the-chatbot:transfer:${transfer.id}`,
    );
    expect(
      requests[1].updateCells?.rows?.[0].values?.[0].userEnteredValue
        ?.numberValue,
    ).toBe(-100.25);
    expect(
      requests[3].updateCells?.rows?.[0].values?.[0].userEnteredValue
        ?.numberValue,
    ).toBe(100.25);
    const serialDate =
      requests[0].updateCells?.rows?.[0].values?.[0].userEnteredValue
        ?.numberValue;
    expect(new Date(((serialDate ?? 0) - 25569) * 86400000).toISOString()).toBe(
      "2026-09-04T00:00:00.000Z",
    );
  });

  test("finds a linked pair after row reordering, deduplicates retries, and removes only both entries", async () => {
    const note = `the-chatbot:transfer:${transfer.id}`;
    const { gateway, batchUpdate } = setup(
      [
        row("Caju", "100,25", note),
        row("NuConta", "20", "User note"),
        {},
        row("NuConta", "-100,25", note),
      ],
      6,
    );
    const transactions = await gateway.getAllTransactions(transfer);
    expect(transactions.map((item) => item.transferId)).toEqual([
      transfer.id,
      undefined,
      transfer.id,
    ]);
    await gateway.saveTransfer(transfer, false);
    expect(batchUpdate).not.toHaveBeenCalled();
    await gateway.saveTransfer({ ...transfer, value: 80 }, true);
    expect(
      batchUpdate.mock.calls[0][0].requestBody?.requests?.map(
        (request) => request.updateCells?.start?.rowIndex,
      ),
    ).toEqual([2, 2, 5, 5]);
    await gateway.deleteTransactions(transfer, () => [0, 2]);
    expect(
      batchUpdate.mock.calls[1][0].requestBody?.requests?.map((request) => [
        request.copyPaste?.source?.startRowIndex ??
          request.updateCells?.range?.startRowIndex,
        request.copyPaste?.destination?.startRowIndex,
      ]),
    ).toEqual([
      [5, undefined],
      [5, undefined],
      [3, 2],
      [3, 2],
      [4, undefined],
      [4, undefined],
    ]);
  });

  test("closes the gap of a deleted transaction by moving the rows below it up, around the formula column", async () => {
    const { gateway, get, batchUpdate } = setup([
      row("NuConta", "-10", ""),
      row("NuConta", "-20", ""),
      row("Caju", "30", "the-chatbot:bill:bill-id:2026-09"),
    ]);
    await gateway.deleteTransactions(transfer, (transactions) => [
      transactions.findIndex((item) => item.value === -10),
    ]);
    expect(get).toHaveBeenCalledOnce();
    const journal = (startRowIndex: number, endRowIndex: number) => [
      {
        sheetId: 42,
        startRowIndex,
        endRowIndex,
        startColumnIndex: 1,
        endColumnIndex: 2,
      },
      {
        sheetId: 42,
        startRowIndex,
        endRowIndex,
        startColumnIndex: 3,
        endColumnIndex: 7,
      },
    ];
    const destinations = journal(2, 4);
    expect(batchUpdate.mock.calls[0][0].requestBody?.requests).toEqual([
      ...journal(3, 5).map((source, index) => ({
        copyPaste: {
          source,
          destination: destinations[index],
          pasteType: "PASTE_NORMAL",
        },
      })),
      ...journal(4, 5).map((range) => ({
        updateCells: { range, fields: "userEnteredValue,note" },
      })),
    ]);
  });

  test("refuses to delete a transaction the journal no longer has", async () => {
    const { gateway, batchUpdate } = setup([row("NuConta", "-10", "")]);
    await expect(
      gateway.deleteTransactions(transfer, () => [1]),
    ).rejects.toThrow(ValidationException);
    expect(batchUpdate).not.toHaveBeenCalled();
  });

  test("reconciles a bill payment from its durable note using the original values", async () => {
    const paymentId = "bill-id:2026-09";
    const { gateway, batchUpdate } = setup([
      row("NuConta", "-120,25", `the-chatbot:bill:${paymentId}`),
    ]);
    const payment = await gateway.addBillPayment({
      ...transfer,
      bankAccount: "Caju",
      paymentId,
      value: 900,
    });
    expect(payment).toMatchObject({
      paymentId,
      bankAccount: "NuConta",
      value: -120.25,
    });
    expect(batchUpdate).not.toHaveBeenCalled();
  });

  test("does not attempt a partial edit when a transfer's other entry is missing", async () => {
    const { gateway, batchUpdate } = setup([
      row("NuConta", "-100,25", `the-chatbot:transfer:${transfer.id}`),
    ]);
    await expect(gateway.saveTransfer(transfer, true)).rejects.toThrow(
      ValidationException,
    );
    expect(batchUpdate).not.toHaveBeenCalled();
  });
});

describe("Google Sheets limits and failures", () => {
  const quotaError = Object.assign(
    new Error("Quota exceeded for quota metric 'Read requests'"),
    { status: 429 },
  );
  const operations: [
    string,
    (gateway: GoogleCashFlowSpreadsheetGateway) => Promise<unknown>,
  ][] = [
    ["the journal", (gateway) => gateway.getAllTransactions(transfer)],
    ["the dashboard", (gateway) => gateway.getDashboard(transfer)],
    ["the lists", (gateway) => gateway.getLists(transfer)],
    [
      "an edit",
      (gateway) => gateway.updateTransaction(transfer, 0, (it) => it),
    ],
    ["a delete", (gateway) => gateway.deleteTransactions(transfer, () => [0])],
    ["a transfer", (gateway) => gateway.saveTransfer(transfer, false)],
    [
      "a bill payment",
      (gateway) =>
        gateway.addBillPayment({
          ...transfer,
          bankAccount: "NuConta",
          paymentId: "bill-id:2026-09",
        }),
    ],
  ];

  test.each(operations)(
    "answers at once that Google is busy when it refuses to read for %s",
    async (_name, run) => {
      const { gateway, get, batchUpdate } = setup([row("NuConta", "-20", "")]);
      get.mockRejectedValue(quotaError);
      await expect(run(gateway)).rejects.toThrow(TooManyRequestsException);
      await expect(run(gateway)).rejects.toMatchObject({
        message: expect.stringContaining("try again in a minute"),
        cause: quotaError,
      });
      expect(batchUpdate).not.toHaveBeenCalled();
    },
  );

  test("never sends a write again after Google refuses it or its answer is lost", async () => {
    const { gateway, batchUpdate } = setup([row("NuConta", "-20", "")]);
    batchUpdate.mockRejectedValueOnce(quotaError);
    await expect(gateway.saveTransfer(transfer, false)).rejects.toThrow(
      TooManyRequestsException,
    );
    expect(batchUpdate).toHaveBeenCalledTimes(1);
    batchUpdate.mockRejectedValueOnce(new Error("socket hang up"));
    await expect(gateway.saveTransfer(transfer, false)).rejects.toThrow(
      ServiceException,
    );
    expect(batchUpdate).toHaveBeenCalledTimes(2);
  });

  test("explains a journal the app has no access to", async () => {
    const { gateway, get } = setup();
    get.mockRejectedValue(Object.assign(new Error("Denied"), { status: 403 }));
    await expect(gateway.getAllTransactions(transfer)).rejects.toThrow(
      "does not have access to your spreadsheet",
    );
  });
});

describe("Google Sheets dashboard", () => {
  function column(startColumn: number, startRow: number, items: string[]) {
    return {
      startColumn,
      startRow,
      rowData: items.map((formattedValue) => ({
        values: [{ formattedValue }],
      })),
    };
  }

  function flow(title: string, year: number, september: number) {
    const balance = Array.from({ length: 18 }, () => ({}));
    balance[17] = {
      formattedValue: "rounded",
      effectiveValue: { numberValue: september },
    };
    return {
      properties: { title },
      data: [
        {
          startRow: 3,
          startColumn: 1,
          rowData: [{ values: [{ effectiveValue: { numberValue: year } }] }],
        },
        {
          startRow: 119,
          startColumn: 1,
          rowData: [
            {},
            { values: [{ formattedValue: "Caju" }] },
            { values: [{ formattedValue: "NuConta" }, ...balance.slice(1)] },
          ],
        },
      ],
    };
  }

  const properties = (title: string, rowCount = 200, columnCount = 26) => ({
    properties: { title, gridProperties: { rowCount, columnCount } },
  });

  test("reads the journal, lists and balances of the right year in one request", async () => {
    const { gateway, get } = setup();
    get.mockResolvedValueOnce({
      data: {
        sheets: [
          properties("Diário"),
          properties("Fluxo de Caixa"),
          properties("Fluxo de Caixa 2025"),
          properties("Fluxo de Caixa 2020", 90),
          properties("Fluxo de Caixa antigo"),
        ],
      },
    });
    get.mockResolvedValueOnce({
      data: {
        sheets: [
          flow("Fluxo de Caixa 2025", 2025, 1),
          flow("Fluxo de Caixa", 2026, 512.345),
          {
            properties: { title: "DADOS Gerais + Plano de Contas" },
            data: [
              column(3, 8, ["Delivery", ""]),
              column(3, 14, ["Internet"]),
              column(1, 8, ["Salário"]),
              column(1, 16, ["Transferência"]),
              column(5, 8, ["NuConta", "Caju"]),
            ],
          },
          {
            properties: {
              sheetId: 42,
              title: "Diário",
              gridProperties: { rowCount: 1000 },
            },
            data: [{ rowData: [{}, {}, row("NuConta", "-20", "")] }],
          },
        ],
      },
    });

    const dashboard = await gateway.getDashboard(
      transfer,
      new Date("2026-09-04T12:00:00Z"),
    );

    expect(dashboard).toMatchObject({
      transactions: [{ bankAccount: "NuConta", value: -20 }],
      expenseCategories: ["Delivery", "Internet"],
      earningCategories: ["Salário", "Transferência"],
      bankAccounts: ["NuConta", "Caju"],
      bankAccountStatuses: [{ bankAccount: "NuConta", balance: 512.345 }],
    });
    expect(get).toHaveBeenCalledTimes(2);
    const ranges = [get.mock.calls[1][0].ranges ?? []].flat();
    expect(ranges).toEqual(
      expect.arrayContaining([
        "Diário!B:G",
        "'Fluxo de Caixa'!B120:S135",
        "'Fluxo de Caixa 2025'!B4",
      ]),
    );
    expect(ranges.join()).not.toContain("2020");
    expect(ranges.join()).not.toContain("antigo");
  });

  test.each([
    [120, "S120"],
    [130, "S130"],
    [135, "S135"],
    [136, "S135"],
  ])(
    "reads the balances of a yearly sheet with %i rows without going past its end",
    async (rowCount, lastCell) => {
      const { gateway, get } = setup();
      get.mockResolvedValueOnce({
        data: { sheets: [properties("Fluxo de Caixa", rowCount)] },
      });
      get.mockResolvedValueOnce({
        data: { sheets: [flow("Fluxo de Caixa", 2026, 512.345)] },
      });
      await expect(
        gateway.getBankAccountsStatus(
          transfer,
          new Date("2026-09-04T12:00:00Z"),
        ),
      ).resolves.toEqual([{ bankAccount: "NuConta", balance: 512.345 }]);
      expect(get.mock.calls[1][0].ranges).toEqual([
        "'Fluxo de Caixa'!B4",
        `'Fluxo de Caixa'!B120:${lastCell}`,
      ]);
    },
  );
});
