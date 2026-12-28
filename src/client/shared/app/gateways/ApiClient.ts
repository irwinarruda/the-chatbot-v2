import type { z } from "zod";
import { parseApiError } from "~/client/shared/error/ApiError";
import type { Endpoint } from "~/shared/contracts/http/endpoint";

type Sent<Name extends string, Schema extends z.ZodType> =
  z.input<Schema> extends void
    ? { [Key in Name]?: undefined }
    : { [Key in Name]: z.input<Schema> };

type EndpointCall<
  Params extends z.ZodType,
  Body extends z.ZodType,
  Query extends z.ZodType,
> = Sent<"params", Params> &
  Sent<"body", Body> &
  Partial<Sent<"query", Query>> &
  Pick<RequestInit, "signal" | "keepalive">;

export class ApiClient {
  private controller = new AbortController();

  constructor(private readonly onUnauthorized: () => void) {}

  cancelPendingRequests() {
    this.controller.abort();
    this.controller = new AbortController();
  }

  async call<
    Params extends z.ZodType,
    Body extends z.ZodType,
    Result extends z.ZodType,
    Query extends z.ZodType,
  >(
    endpoint: Endpoint<Params, Body, Result, Query>,
    { params, body, query, ...options }: EndpointCall<Params, Body, Query>,
  ): Promise<z.output<Result>> {
    const url = `${toPath(endpoint.path, params)}${toQueryString(query)}`;
    const request: RequestInit = { ...options, method: endpoint.method };
    if (endpoint.body) {
      request.headers = { "Content-Type": "application/json" };
      request.body = JSON.stringify(body);
    }
    const response = await this.request(url, request);
    if (!endpoint.result) return undefined as z.output<Result>;
    return endpoint.result.parse(await response.json());
  }

  async request(url: string, options?: RequestInit): Promise<Response> {
    const { signal } = this.controller;
    const requestSignal = options?.signal
      ? combineSignals([signal, options.signal])
      : signal;
    const response = await fetch(url, { ...options, signal: requestSignal });
    signal.throwIfAborted();
    if (response.ok) return response;
    const error = await parseApiError(response);
    signal.throwIfAborted();
    if (response.status === 401) this.onUnauthorized();
    throw error;
  }
}

function toPath(template: string, params: unknown) {
  const values = new Map(Object.entries(params ?? {}));
  return template.replace(/\$(\w+)/g, (_, name: string) =>
    encodeURIComponent(String(values.get(name))),
  );
}

function toQueryString(query: unknown) {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value !== undefined) search.set(name, String(value));
  }
  return search.size > 0 ? `?${search}` : "";
}

function combineSignals(signals: AbortSignal[]) {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) controller.abort(signal.reason);
    signal.addEventListener("abort", () => controller.abort(signal.reason), {
      signal: controller.signal,
    });
  }
  return controller.signal;
}
