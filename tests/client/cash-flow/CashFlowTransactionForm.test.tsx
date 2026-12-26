import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { CashFlowTransactionForm } from "~/client/modules/cash-flow/screens/CashFlowScreen/CashFlowTransactionForm";
import { getDictionary } from "~/client/shared/i18n/dictionary";

const t = getDictionary("en").cashFlowPage;

test("keeps what was typed when fresh accounts and categories arrive", async () => {
  const user = userEvent.setup();
  const props = {
    earningCategories: [],
    formId: "transaction-form",
    isSubmitting: false,
    onSubmit: vi.fn(),
    open: true,
    t,
  };
  const { rerender } = render(
    <CashFlowTransactionForm
      {...props}
      bankAccounts={["NuConta"]}
      expenseCategories={["Food"]}
    />,
  );
  const description = screen.getByLabelText(t.descriptionLabel);
  await user.type(description, "Lunch");
  rerender(
    <CashFlowTransactionForm
      {...props}
      bankAccounts={["NuConta"]}
      expenseCategories={["Food"]}
    />,
  );
  expect(description).toHaveValue("Lunch");
});
