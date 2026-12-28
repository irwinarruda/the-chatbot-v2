import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";
import { CashFlowSpreadsheetType } from "./cash-flow-spreadsheet-type";

export class CashFlowSpreadsheet {
  id: string;
  idUser: string;
  idSheet: string;
  type: CashFlowSpreadsheetType;
  createdAt: Date;
  updatedAt: Date;

  constructor() {
    this.id = uuidv4();
    this.idUser = "";
    this.idSheet = "";
    this.type = CashFlowSpreadsheetType.Google;
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }

  toJSON() {
    return {
      id: this.id,
      idUser: this.idUser,
      idSheet: this.idSheet,
      type: this.type.toLowerCase(),
      createdAt: this.createdAt.toISOString(),
      updatedAt: this.updatedAt.toISOString(),
    };
  }
}

export function parseSpreadsheetId(url: string): string {
  const id = url.includes("docs.google.com/spreadsheets")
    ? url.split("/")[5]
    : undefined;
  assertValid(id, "Invalid url", "Please provide a valid Google Sheets URL");
  return id;
}
