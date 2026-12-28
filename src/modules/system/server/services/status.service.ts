import { Status } from "~/modules/system/domain/status";
import type { DatabaseStatusRepository } from "~/modules/system/server/repositories/database-status.repository";
import type {
  AiConfig,
  DatabaseConfig,
  DeploymentConfig,
} from "~/server/shared/config/config";

export class StatusService {
  constructor(
    private readonly databaseStatus: DatabaseStatusRepository,
    private readonly databaseConfig: DatabaseConfig,
    private readonly aiConfig: AiConfig,
    private readonly deploymentConfig: DeploymentConfig,
  ) {}

  async getStatus(): Promise<Status> {
    const database = await this.databaseStatus.read(this.databaseConfig.name);
    return new Status(
      database.serverVersion,
      database.maxConnections,
      database.openConnections,
      this.aiConfig.model,
      this.deploymentConfig.commitSha,
    );
  }
}
