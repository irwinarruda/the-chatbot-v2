import { AsyncLocalStorage } from "node:async_hooks";
import {
  DiagConsoleLogger,
  type DiagLogger,
  DiagLogLevel,
  diag,
  type Logger,
  SeverityNumber,
} from "@opentelemetry/api";
import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-proto";
import { resourceFromAttributes } from "@opentelemetry/resources";
import {
  LoggerProvider,
  SimpleLogRecordProcessor,
} from "@opentelemetry/sdk-logs";
import type {
  DeploymentConfig,
  TelemetryConfig,
} from "~/server/shared/config/config";
import {
  type LogAttributes,
  type LogEventDTO,
  type LoggerGateway,
  LogSeverity,
} from "~/server/shared/gateways/logger";

const exportTimeoutMs = 2_000;
const attributeValueLengthLimit = 4_000;
const severityNumbers: Record<LogSeverity, SeverityNumber> = {
  [LogSeverity.Info]: SeverityNumber.INFO,
  [LogSeverity.Warn]: SeverityNumber.WARN,
  [LogSeverity.Error]: SeverityNumber.ERROR,
};

export type KeepAlive = (pending: Promise<unknown>) => void;

export class OtelLoggerGateway implements LoggerGateway {
  private readonly exporter: OTLPLogExporter;
  private readonly logger: Logger;
  private readonly scopes = new AsyncLocalStorage<LogAttributes>();

  constructor(
    telemetry: TelemetryConfig,
    deployment: DeploymentConfig,
    private readonly keepAlive: KeepAlive,
    diagnostics: DiagLogger = new DiagConsoleLogger(),
  ) {
    diag.setLogger(diagnostics, {
      logLevel: DiagLogLevel.ERROR,
      suppressOverrideMessage: true,
    });
    this.exporter = new OTLPLogExporter({
      url: telemetry.logsEndpoint,
      headers: telemetry.logsHeaders,
      timeoutMillis: exportTimeoutMs,
    });
    const provider = new LoggerProvider({
      resource: resourceFromAttributes({
        "service.name": telemetry.serviceName,
        "service.version": deployment.commitSha,
        "deployment.environment.name": deployment.environment,
      }),
      logRecordLimits: { attributeValueLengthLimit },
      processors: [new SimpleLogRecordProcessor({ exporter: this.exporter })],
    });
    this.logger = provider.getLogger(telemetry.serviceName);
  }

  emit(event: LogEventDTO): void {
    this.logger.emit({
      eventName: event.name,
      severityNumber: severityNumbers[event.severity],
      severityText: event.severity.toUpperCase(),
      body: event.message,
      attributes: {
        "event.name": event.name,
        ...this.scopes.getStore(),
        ...event.attributes,
      },
    });
    this.keepAlive(this.exporter.forceFlush());
  }

  scope<T>(attributes: LogAttributes, run: () => T): T {
    return this.scopes.run({ ...this.scopes.getStore(), ...attributes }, run);
  }
}
