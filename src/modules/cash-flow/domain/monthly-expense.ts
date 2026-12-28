import { v4 as uuidv4 } from "uuid";
import { assertValid } from "~/shared/domain/domain-errors";

export interface MonthlyExpenseConfig {
  id?: string;
  idUser: string;
  name: string;
  expectedAmount?: number;
  dueDay?: number;
  category?: string;
  defaultBankAccount?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RestoredMonthlyExpenseConfig extends MonthlyExpenseConfig {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export class MonthlyExpense {
  id: string;
  idUser: string;
  name: string;
  expectedAmount?: number;
  dueDay?: number;
  category?: string;
  defaultBankAccount?: string;
  createdAt: Date;
  updatedAt: Date;

  constructor(config: MonthlyExpenseConfig) {
    assertValid(config.idUser, "Monthly expense owner is required");
    this.id = config.id ?? uuidv4();
    this.idUser = config.idUser;
    this.name = parseText("name", config.name);
    this.expectedAmount = parseExpectedAmount(config.expectedAmount);
    this.dueDay = parseDueDay(config.dueDay);
    this.category = parseOptionalText("category", config.category);
    this.defaultBankAccount = parseOptionalText(
      "default bank account",
      config.defaultBankAccount,
    );
    this.createdAt = config.createdAt ?? new Date();
    this.updatedAt = config.updatedAt ?? new Date();
  }

  static restore(config: RestoredMonthlyExpenseConfig): MonthlyExpense {
    return new MonthlyExpense(config);
  }

  rename(name: string): void {
    this.name = parseText("name", name);
    this.updatedAt = new Date();
  }

  changeExpectedAmount(expectedAmount?: number): void {
    this.expectedAmount = parseExpectedAmount(expectedAmount);
    this.updatedAt = new Date();
  }

  changeDueDay(dueDay?: number): void {
    this.dueDay = parseDueDay(dueDay);
    this.updatedAt = new Date();
  }

  changeCategory(category?: string): void {
    this.category = parseOptionalText("category", category);
    this.updatedAt = new Date();
  }

  changeDefaultBankAccount(defaultBankAccount?: string): void {
    this.defaultBankAccount = parseOptionalText(
      "default bank account",
      defaultBankAccount,
    );
    this.updatedAt = new Date();
  }
}

function parseText(field: string, text: string): string {
  const value = text.trim();
  assertValid(
    value && value.length <= 160,
    `Monthly expense ${field} must be present and have at most 160 characters`,
  );
  return value;
}

function parseOptionalText(field: string, text?: string): string | undefined {
  return text === undefined ? undefined : parseText(field, text);
}

function parseExpectedAmount(expectedAmount?: number): number | undefined {
  if (expectedAmount === undefined) return undefined;
  assertValid(
    Number.isFinite(expectedAmount) && expectedAmount > 0,
    "Monthly expense expected amount must be a positive number",
  );
  return Math.round(expectedAmount * 100) / 100;
}

function parseDueDay(dueDay?: number): number | undefined {
  assertValid(
    dueDay === undefined ||
      (Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31),
    "Monthly expense due day must be between 1 and 31",
  );
  return dueDay;
}
