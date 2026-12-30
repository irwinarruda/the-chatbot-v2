type Init = Omit<ResponseInit, "body" | "statusText">;

export function jsonResponse(data: unknown, init?: Init): Response {
  if (data === undefined) {
    return new Response(undefined, { status: 204, ...init });
  }
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init,
  });
}

export function textResponse(data: string | undefined, init?: Init): Response {
  if (data === undefined) {
    return new Response(undefined, { status: 204, ...init });
  }
  return new Response(data, {
    status: 200,
    headers: { "Content-Type": "text/plain" },
    ...init,
  });
}

export function okResponse(init?: Init): Response {
  return new Response(undefined, { status: 200, ...init });
}

export function redirectResponse(url: string, init?: Init): Response {
  const headers = new Headers(init?.headers);
  headers.set("Location", url);
  const { headers: _headers, ...rest } = init ?? {};
  return new Response(undefined, {
    status: 302,
    headers,
    ...rest,
  });
}
