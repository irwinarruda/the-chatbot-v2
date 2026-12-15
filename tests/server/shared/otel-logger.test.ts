import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { DiagLogger } from "@opentelemetry/api";
import { LogSeverity } from "~/server/shared/gateways/logger";
import { OtelLoggerGateway } from "~/server/shared/gateways/otel.logger";

interface ReceivedExport {
  path: string | undefined;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

async function startCollector(statusCode = 200) {
  const received: ReceivedExport[] = [];
  const server: Server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      received.push({
        path: request.url,
        headers: request.headers,
        body: Buffer.concat(chunks).toString("latin1"),
      });
      response.writeHead(statusCode).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    received,
    endpoint: `http://127.0.0.1:${port}/v1/logs`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function createGateway(endpoint: string, diagnostics?: DiagLogger) {
  const pending: Promise<unknown>[] = [];
  const gateway = new OtelLoggerGateway(
    {
      serviceName: "the-chatbot-test",
      logsEndpoint: endpoint,
      logsHeaders: { Authorization: "Bearer test-token", "X-Dataset": "logs" },
    },
    { commitSha: "abc123", environment: "test" },
    (promise) => pending.push(promise),
    diagnostics,
  );
  return { gateway, pending };
}

describe("OtelLoggerGateway", () => {
  test("delivers an event over OTLP before the kept-alive work settles", async () => {
    const collector = await startCollector();
    try {
      const { gateway, pending } = createGateway(collector.endpoint);

      gateway.emit({
        name: "http.request",
        severity: LogSeverity.Error,
        message: "GET /chat 500",
        attributes: { "http.route": "/chat", skipped: undefined },
      });
      expect(pending).toHaveLength(1);
      await Promise.all(pending);

      expect(collector.received).toHaveLength(1);
      const [exported] = collector.received;
      expect(exported.path).toBe("/v1/logs");
      expect(exported.headers.authorization).toBe("Bearer test-token");
      expect(exported.headers["x-dataset"]).toBe("logs");
      expect(exported.headers["content-type"]).toBe("application/x-protobuf");
      for (const text of [
        "the-chatbot-test",
        "abc123",
        "event.name",
        "http.request",
        "GET /chat 500",
        "http.route",
        "ERROR",
      ]) {
        expect(exported.body).toContain(text);
      }
      expect(exported.body).not.toContain("skipped");
    } finally {
      await collector.close();
    }
  });

  test("delivers every event of simultaneous requests, each with its own scope", async () => {
    const collector = await startCollector();
    try {
      const { gateway, pending } = createGateway(collector.endpoint);

      await Promise.all(
        ["request-a", "request-b", "request-c"].map((id) =>
          gateway.scope({ "request.id": id }, async () => {
            await new Promise((resolve) => setTimeout(resolve, 5));
            gateway.emit({
              name: "http.request",
              severity: LogSeverity.Info,
              message: `done ${id}`,
            });
          }),
        ),
      );
      await Promise.all(pending);

      expect(collector.received).toHaveLength(3);
      for (const id of ["request-a", "request-b", "request-c"]) {
        const exported = collector.received.find((entry) =>
          entry.body.includes(`done ${id}`),
        );
        expect(exported?.body).toContain(id);
        expect(
          ["request-a", "request-b", "request-c"].filter((other) =>
            exported?.body.includes(other),
          ),
        ).toEqual([id]);
      }
    } finally {
      await collector.close();
    }
  });

  test("reports a refused export to its diagnostics and never throws or rejects", async () => {
    const collector = await startCollector(401);
    try {
      const reported: string[] = [];
      const ignore = () => {};
      const { gateway, pending } = createGateway(collector.endpoint, {
        error: (message) => reported.push(message),
        warn: ignore,
        info: ignore,
        debug: ignore,
        verbose: ignore,
      });

      gateway.emit({
        name: "http.request",
        severity: LogSeverity.Info,
        message: "GET / 200",
      });

      await expect(Promise.all(pending)).resolves.toBeDefined();
      await vi.waitFor(() => expect(reported).toHaveLength(1));
      expect(reported[0]).toContain("Unauthorized");
      expect(reported[0]).not.toContain("test-token");
    } finally {
      await collector.close();
    }
  });
});
