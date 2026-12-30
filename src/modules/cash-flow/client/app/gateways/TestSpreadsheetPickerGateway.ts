import type { ISpreadsheetPickerGateway } from "./ISpreadsheetPickerGateway";

export class TestSpreadsheetPickerGateway implements ISpreadsheetPickerGateway {
  async pickSpreadsheet() {
    return "https://docs.google.com/spreadsheets/d/demo-spreadsheet/edit";
  }
}
