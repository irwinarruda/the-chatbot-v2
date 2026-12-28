import { CashFlowSpreadsheet } from "~/modules/cash-flow/domain/cash-flow-spreadsheet";
import type { CashFlowSpreadsheetType } from "~/modules/cash-flow/domain/cash-flow-spreadsheet-type";
import type { DatabaseGateway } from "~/server/shared/database/database";

export class CashFlowSpreadsheetRepository {
  constructor(private readonly database: DatabaseGateway) {}

  async get(idUser: string): Promise<CashFlowSpreadsheet | undefined> {
    const rows = await this.database.sql<DbCashFlowSpreadsheet[]>`
      SELECT * FROM cash_flow_spreadsheets
      WHERE id_user = ${idUser}
    `;
    return rows.map(toSpreadsheet)[0];
  }

  async create(sheet: CashFlowSpreadsheet): Promise<void> {
    await this.database.sql`
      INSERT INTO cash_flow_spreadsheets (id, id_user, id_sheet, type, created_at, updated_at)
      VALUES (${sheet.id}, ${sheet.idUser}, ${sheet.idSheet}, ${sheet.type}, ${sheet.createdAt}, ${sheet.updatedAt})
    `;
  }

  async save(sheet: CashFlowSpreadsheet): Promise<void> {
    await this.database.sql`
      UPDATE cash_flow_spreadsheets
      SET id_sheet = ${sheet.idSheet}, updated_at = ${sheet.updatedAt}
      WHERE id = ${sheet.id}
    `;
  }

  async withLock<T>(sheetId: string, operation: () => Promise<T>): Promise<T> {
    return this.database.transaction(async (sql) => {
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`cash-flow:${sheetId}`}, 0))`;
      return operation();
    });
  }
}

function toSpreadsheet(row: DbCashFlowSpreadsheet): CashFlowSpreadsheet {
  const sheet = new CashFlowSpreadsheet();
  sheet.id = row.id;
  sheet.idUser = row.id_user;
  sheet.idSheet = row.id_sheet;
  sheet.type = row.type;
  sheet.createdAt = row.created_at;
  sheet.updatedAt = row.updated_at;
  return sheet;
}

interface DbCashFlowSpreadsheet {
  id: string;
  id_user: string;
  id_sheet: string;
  type: CashFlowSpreadsheetType;
  created_at: Date;
  updated_at: Date;
}
