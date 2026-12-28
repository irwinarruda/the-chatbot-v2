import { beforeEach, describe, expect, test } from "vitest";
import { Chat } from "~/modules/chat/domain/chat";
import { MessageContentType } from "~/modules/chat/domain/message-content-type";
import { ToolResultStatus } from "~/modules/chat/domain/tool-result-status";
import { orquestrator } from "~/tests/support/orchestrator";

describe("monthly expense AI tools", () => {
  beforeEach(async () => {
    await orquestrator.clearDatabase();
  });

  test("creates, lists with its category and default account, and completes a recurring bill", async () => {
    const user = await orquestrator.createUser();
    const chat = new Chat();
    chat.idUser = user.id;
    const sourceMessage = chat.addUserTextMessage(
      "Cadastre a conta de energia todo mês",
    );

    const created = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "create-monthly-expense",
        name: "create_monthly_expense",
        arguments: {
          name: "Conta de energia",
          expected_amount: 150,
          due_day: 12,
        },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );
    expect(created.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: {
        expense: {
          name: "Conta de energia",
          expectedAmount: 150,
          isPaid: false,
        },
      },
    });
    const [expense] =
      await orquestrator.monthlyExpenseService.listMonthlyExpenses(user.id);

    const paid = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "pay-monthly-expense",
        name: "set_monthly_expense_paid",
        arguments: { expense_id: expense.expense.id, is_paid: true },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );
    await orquestrator.monthlyExpenseService.updateMonthlyExpense({
      idUser: user.id,
      id: expense.expense.id,
      category: "Moradia",
      defaultBankAccount: "NuConta",
    });
    const listed = await orquestrator.aiToolService.execute(
      {
        type: MessageContentType.ToolCall,
        callId: "list-monthly-expenses",
        name: "list_monthly_expenses",
        arguments: { status: "Paid" },
      },
      { idUser: chat.idUser, idSourceMessage: sourceMessage.id },
    );

    expect(paid.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: { expense: { isPaid: true } },
    });
    expect(listed.outcome).toMatchObject({
      status: ToolResultStatus.Succeeded,
      data: {
        count: 1,
        expenses: [{ category: "Moradia", defaultBankAccount: "NuConta" }],
      },
    });
  });
});
