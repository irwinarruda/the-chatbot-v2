import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";
import { orquestrator } from "~/tests/support/orchestrator";

const Origin = "http://localhost:3000";
const DayMs = 86_400_000;
const NoisyHeaders = new Set([
  "content-security-policy",
  "cross-origin-opener-policy",
  "cross-origin-resource-policy",
  "permissions-policy",
  "referrer-policy",
  "strict-transport-security",
  "x-content-type-options",
  "x-frame-options",
  "x-xss-protection",
]);

interface RecordedRequest {
  token?: string;
  bearer?: string;
  body?: unknown;
  raw?: string;
  headers?: Record<string, string>;
}

// The preview run has other settings, so the transcript names them.
function hideSettings(text: string): string {
  const { google, googleSheets, whatsApp } = orquestrator.config;
  const verifyToken = new URLSearchParams({
    "hub.verify_token": whatsApp.webhookVerifyToken,
  }).toString();
  const redirectUri = encodeURIComponent(google.webRedirectUri);
  return text
    .replaceAll(verifyToken, "hub.verify_token=<verify token>")
    .replaceAll(`client_id=${google.clientId}&`, "client_id=<client id>&")
    .replaceAll(`redirect_uri=${redirectUri}&`, "redirect_uri=<web redirect>&")
    .replaceAll(`"appId":"${googleSheets.pickerAppId}"`, '"appId":"<app id>"')
    .replaceAll(
      `"developerKey":"${googleSheets.pickerApiKey}"`,
      '"developerKey":"<developer key>"',
    )
    .replaceAll(`/d/${googleSheets.testSheetId}/`, "/d/<sheet id>/");
}

export function createHttpRecorder() {
  const handle = createStartHandler(defaultStreamHandler);
  const ids = new Map<string, string>();
  const exchanges: string[] = [];

  function hideIds(text: string): string {
    return text
      .replace(
        /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g,
        (id) => {
          if (id.startsWith("00000000-")) return id;
          const name = ids.get(id) ?? `<id ${ids.size + 1}>`;
          ids.set(id, name);
          return name;
        },
      )
      .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g, (instant) =>
        Math.abs(Date.parse(instant) - Date.now()) < DayMs ? "<now>" : instant,
      )
      .replace(/"month":"202\d-\d{2}"/g, '"month":"<current month>"')
      .replace(/"client_id_issued_at":\d+/, '"client_id_issued_at":"<now>"')
      .replace(/\btc[a-z]_[\w-]+/g, "<secret>")
      .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "<jwt>");
  }

  async function send(
    method: string,
    path: string,
    { token, bearer, body, raw, headers }: RecordedRequest = {},
  ) {
    const request = new Request(`${Origin}${path}`, {
      method,
      headers: {
        origin: Origin,
        ...(token && { cookie: `web_auth_token=${token}` }),
        ...(bearer && { authorization: `Bearer ${bearer}` }),
        ...(body !== undefined && { "content-type": "application/json" }),
        ...headers,
      },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
    const response = await Promise.resolve(handle(request)).catch(
      (error: Error) => new Response(`threw ${error.name}`, { status: 599 }),
    );
    const text = await response.text();
    const kept = [...response.headers]
      .filter(([name]) => !NoisyHeaders.has(name))
      .map(([name, value]) => `${name}: ${value}`);
    const sent = raw ?? (body === undefined ? "" : JSON.stringify(body));
    exchanges.push(
      hideIds(
        hideSettings(
          [
            `${method} ${path} ${sent}`.trim(),
            `${response.status} ${kept.join("; ")}`.trim(),
            text,
          ].join("\n"),
        ),
      ),
    );
    return { status: response.status, headers: response.headers, text };
  }

  async function sendJson(
    method: string,
    path: string,
    request?: RecordedRequest,
  ) {
    const { text } = await send(method, path, request);
    return JSON.parse(text);
  }

  return { send, sendJson, transcript: () => exchanges.join("\n\n") };
}
