import fs from "node:fs";
import { runner } from "node-pg-migrate";
import type { DatabaseConfig } from "~/server/shared/config/config";
import { migrationsDir } from "~/server/shared/config/paths";
import type { DatabaseGateway } from "~/server/shared/database/database";
import type { MigrationsGateway } from "./migrations";

const noopLogger = { debug: noop, info: noop, warn: noop, error: noop };
const UNDEFINED_TABLE_ERROR_CODE = "42P01";

type PostgresErrorLike = {
  code?: string;
};

export class NodePgMigrationsGateway implements MigrationsGateway {
  constructor(
    private readonly database: DatabaseGateway,
    private readonly databaseConfig: DatabaseConfig,
  ) {}

  async listPending(): Promise<string[]> {
    const files = fs.readdirSync(migrationsDir());
    const allFiles = files
      .filter((f) => /^\d+_.+\.(ts|js)$/.test(f))
      .sort()
      .map((f) => f.replace(/\.(ts|js)$/, ""));
    const applied = await this.appliedNames();
    return allFiles.filter((f) => !applied.includes(f));
  }

  async runPending(): Promise<string[]> {
    const result = await runner({ ...this.runnerOptions(), direction: "up" });
    return result.map((m) => m.name);
  }

  async resetAll(): Promise<void> {
    const appliedCount = (await this.appliedNames()).length;
    if (appliedCount === 0) return;
    await runner({
      ...this.runnerOptions(),
      direction: "down",
      count: appliedCount,
    });
  }

  private runnerOptions() {
    return {
      databaseUrl: this.databaseConfig.connectionString,
      dir: migrationsDir(),
      migrationsTable: "pgmigrations",
      noLock: true,
      logger: noopLogger,
    };
  }

  private async appliedNames(): Promise<string[]> {
    try {
      const rows = await this.database.sql.unsafe<{ name: string }[]>(
        "SELECT name FROM pgmigrations ORDER BY run_on",
      );
      return rows.map((r) => r.name);
    } catch (error) {
      if ((error as PostgresErrorLike).code !== UNDEFINED_TABLE_ERROR_CODE) {
        throw error;
      }
      return [];
    }
  }
}

function noop() {}
