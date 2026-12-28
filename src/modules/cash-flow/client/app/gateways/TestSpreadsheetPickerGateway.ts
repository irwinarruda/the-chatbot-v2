import type { ISpreadsheetPickerGateway } from "~/modules/cash-flow/client/app/gateways/ISpreadsheetPickerGateway";

export class TestSpreadsheetPickerGateway implements ISpreadsheetPickerGateway {
  async pickSpreadsheet() {
    return "https://docs.google.com/spreadsheets/d/demo-spreadsheet/edit";
  }
}
