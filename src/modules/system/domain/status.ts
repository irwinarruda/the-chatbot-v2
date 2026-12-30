export type DatabaseStatus = {
  serverVersion: string;
  maxConnections: number;
  openConnections: number;
};

type AiStatus = {
  modelName: string;
};

type DeploymentStatus = {
  commitSha: string;
};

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
