import { beforeEach, describe, expect, test, vi } from "vitest";
import { CashFlowTransactionType } from "~/modules/cash-flow/domain/cash-flow-transaction-type";
import { Chat } from "~/modules/chat/domain/chat";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";
import { User } from "~/modules/identity/domain/user";
import { createAppGoogleLoginState } from "~/tests/support/create-app-google-login-state";
import { orquestrator } from "~/tests/support/orchestrator";

describe("cash-flow AI tools", () => {
  beforeEach(async () => {
    orquestrator.cashFlowSpreadsheetGateway.reset();
    orquestrator.aiGateway.scriptedTexts = [];
    await orquestrator.clearDatabase();
  });

  async function createUserWithSpreadsheet(phoneNumber: string) {
    const user = new User("Test User", phoneNumber);
    user.bsuid = phoneNumber;
    await orquestrator.userRepository.create(user);
    const state = await createAppGoogleLoginState(
      orquestrator.authService,
      phoneNumber,
    );
    await orquestrator.authService.handleGoogleRedirect(state, "rightCode");
    await orquestrator.cashFlowService.addSpreadsheetUrl(
      phoneNumber,
      `https://docs.google.com/spreadsheets/d/${orquestrator.googleSheetsConfig.testSheetId}/edit`,
    );
    return user;
  }

  test("records a batch together, in call order, and returns the balance after every record", async () => {
    const phoneNumber = "5511987654321";
    const user = await createUserWithSpreadsheet(phoneNumber);
    await orquestrator.cashFlowService.addTransaction({
      type: CashFlowTransactionType.Earning,
      phoneNumber,
      date: new Date(),
      value: 1000,
      category: "Salário",
      description: "Salário",
      bankAccount: "NuConta",
    });
    orquestrator.aiGateway.scriptedTexts.push(
      JSON.stringify({
        category: "Delivery",
        bank_account: "NuConta",
        description: "Pizza",
      }),
      JSON.stringify({
        category: "Delivery",
        bank_account: "NuConta",
        description: "Sorvete",
      }),
    );
    const chat = new Chat();
    chat.idUser = user.id;
    const sourceMessage = chat.addUserTextMessage(
      "Registre na NuConta: 40 de pizza e 25,50 de sorvete",
    );

    const getLists = vi.spyOn(
      orquestrator.cashFlowSpreadsheetGateway,
      "getLists",
    );
    const results = await orquestrator.aiToolService.executeRound(
      [
        {
          type: MessageContentType.ToolCall,
          callId: "pizza",
          name: "add_transaction",
          arguments: { type: "Expense", value: 40, user_message: "40 pizza" },
        },
        {
          type: MessageContentType.ToolCall,
          callId: "sorvete",
          name: "add_transaction",
          arguments: {
            type: "Expense",
            value: 25.5,
            user_message: "25,50 sorvete",
          },
        },
      ],
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );

    expect(getLists).toHaveBeenCalledOnce();
    getLists.mockRestore();
    expect(results.map((result) => result.callId)).toEqual([
      "pizza",
      "sorvete",
    ]);
    const rows =
      await orquestrator.cashFlowService.getAllTransactions(phoneNumber);
    expect(rows.slice(-2).map((row) => Math.abs(row.value))).toEqual([
      40, 25.5,
    ]);
    for (const result of results) {
      expect(result.outcome).toMatchObject({
        status: ToolResultStatus.Succeeded,
        data: {
          bankAccount: "NuConta",
          bankAccountBalances: [{ bankAccount: "NuConta", balance: 934.5 }],
        },
      });
    }
  });

  test("asks the user to grant access instead of linking a spreadsheet by itself", async () => {
    const phoneNumber = "5511987650000";
    const user = await createUserWithSpreadsheet(phoneNumber);
    const chat = new Chat();
    chat.idUser = user.id;
    const sourceMessage = chat.addUserTextMessage("Link my other sheet");

    const [result] = await orquestrator.aiToolService.executeRound(
      [
        {
          type: MessageContentType.ToolCall,
          callId: "link",
          name: "add_cash_flow_spreadsheet_url",
          arguments: {
            url: "https://docs.google.com/spreadsheets/d/other-sheet/edit",
          },
        },
      ],
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );

    expect(result.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: {
        url: `${orquestrator.googleSheetsConfig.connectUrl}?spreadsheet=other-sheet`,
      },
    });
    const picker =
      await orquestrator.cashFlowService.getSpreadsheetPicker(phoneNumber);
    expect(picker.spreadsheetId).toBe(
      orquestrator.googleSheetsConfig.testSheetId,
    );
  });
});
