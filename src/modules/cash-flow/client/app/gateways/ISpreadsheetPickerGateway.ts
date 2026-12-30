import type { CashFlowSpreadsheetPickerResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow-spreadsheet";

export type ISpreadsheetPickerGateway = {
  pickSpreadsheet(
    picker: CashFlowSpreadsheetPickerResponseDTO,
  ): Promise<string | undefined>;
};
