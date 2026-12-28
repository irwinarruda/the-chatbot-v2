import type {
  LogAttributes,
  LogEventDTO,
  LoggerGateway,
} from "~/server/shared/gateways/logger";

export class MemoryLoggerGateway implements LoggerGateway {
  readonly events: LogEventDTO[] = [];

  emit(event: LogEventDTO): void {
    this.events.push(event);
  }

  scope<T>(_attributes: LogAttributes, run: () => T): T {
    return run();
  }
}
