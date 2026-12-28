export interface DatabaseStatus {
  serverVersion: string;
  maxConnections: number;
  openConnections: number;
}

interface AiStatus {
  modelName: string;
}

interface DeploymentStatus {
  commitSha: string;
}

export class Status {
  updatedAt: Date;
  database: DatabaseStatus;
  ai: AiStatus;
  deployment: DeploymentStatus;

  constructor(
    serverVersion: string,
    maxConnections: number,
    openConnections: number,
    modelName: string,
    commitSha: string,
  ) {
    this.updatedAt = new Date();
    this.database = { serverVersion, maxConnections, openConnections };
    this.ai = { modelName };
    this.deployment = { commitSha };
  }
}
