import { AsyncLocalStorage } from "node:async_hooks";
import type {
  LogAttributes,
  LogEventDTO,
  LoggerGateway,
} from "~/server/shared/gateways/logger";

const stackAttribute = "exception.stacktrace";

export class ConsoleLoggerGateway implements LoggerGateway {
  private readonly scopes = new AsyncLocalStorage<LogAttributes>();

  emit(event: LogEventDTO): void {
    const { [stackAttribute]: stack, ...attributes } = {
      ...this.scopes.getStore(),
      ...event.attributes,
    };
    const line = `[${event.name}] ${event.message} ${JSON.stringify(attributes)}`;
    console[event.severity](stack ? `${line}\n${stack}` : line);
  }

  scope<T>(attributes: LogAttributes, run: () => T): T {
    return this.scopes.run({ ...this.scopes.getStore(), ...attributes }, run);
  }
}
