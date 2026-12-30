export const LogSeverity = {
  Info: "info",
  Warn: "warn",
  Error: "error",
} as const;
export type LogSeverity = ValueOf<typeof LogSeverity>;

export type LogAttributes = Record<
  string,
  string | number | boolean | undefined
>;

export type LogEventDTO = {
  name: string;
  severity: LogSeverity;
  message: string;
  attributes?: LogAttributes;
};

export type LoggerGateway = {
  emit(event: LogEventDTO): void;
  scope<T>(attributes: LogAttributes, run: () => T): T;
};
