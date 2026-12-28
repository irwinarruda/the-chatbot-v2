import type { CashFlowSpreadsheetPickerResponseDTO } from "~/modules/cash-flow/contracts/http/cash-flow-spreadsheet";

export interface ISpreadsheetPickerGateway {
  pickSpreadsheet(
    picker: CashFlowSpreadsheetPickerResponseDTO,
  ): Promise<string | undefined>;
}
