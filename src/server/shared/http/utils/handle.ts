import type { z } from "zod";
import { Http } from "~/server/shared/http/utils/http";
import { parseJsonRequest } from "~/server/shared/http/utils/json-request";
import {
  requiresWebAuthentication,
  requireWebUser,
  type WebAuthContext,
} from "~/server/shared/http/utils/web-user";
import type { Endpoint } from "~/shared/contracts/http/endpoint";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";

export interface RequestContext extends WebAuthContext {
  prefs: PrefsDTO;
}

export interface RouteRequest {
  request: Request;
  params: unknown;
  context: RequestContext;
}

export interface EndpointRequest<
  Params extends z.ZodType,
  Body extends z.ZodType,
  Query extends z.ZodType = z.ZodVoid,
> {
  request: Request;
  context: RequestContext;
  params: z.output<Params>;
  query: z.output<Query>;
  body: z.output<Body>;
}

export function handle<
  Params extends z.ZodType,
  Body extends z.ZodType,
  Result extends z.ZodType,
  Query extends z.ZodType,
>(
  endpoint: Endpoint<Params, Body, Result, Query>,
  handler: (
    input: EndpointRequest<Params, Body, Query>,
  ) => Promise<z.input<Result> | Response>,
) {
  return async ({ request, params, context }: RouteRequest) => {
    if (requiresWebAuthentication(endpoint.path)) requireWebUser(context);
    const result = await handler({
      request,
      context,
      params: endpoint.params?.parse(params) as z.output<Params>,
      query: endpoint.query?.parse(readQuery(request)) as z.output<Query>,
      body: endpoint.body?.parse(
        await parseJsonRequest(request),
      ) as z.output<Body>,
    });
    if (result instanceof Response) return result;
    const { status = 200 } = endpoint;
    if (!endpoint.result) return Http.ok({ status });
    return Http.json(endpoint.result.parse(result), { status });
  };
}

function readQuery(request: Request) {
  const { searchParams } = new URL(request.url);
  const filled = [...searchParams].filter(([, value]) => value !== "");
  return Object.fromEntries(filled.reverse());
}
