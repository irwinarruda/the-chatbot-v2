import type { z } from "zod";
import {
  type EndpointRequest,
  handle,
  type RouteRequest,
} from "~/server/shared/http/utils/handle";
import { requireWebUser } from "~/server/shared/http/utils/web-user";
import type { Endpoint } from "~/shared/contracts/http/endpoint";
import { assertValid } from "~/shared/domain/domain-errors";

type PhoneRequest<
  Params extends z.ZodType,
  Body extends z.ZodType,
  Query extends z.ZodType,
> = EndpointRequest<Params, Body, Query> & { phoneNumber: string };

export function handleWithPhone<
  Params extends z.ZodType,
  Body extends z.ZodType,
  Result extends z.ZodType,
  Query extends z.ZodType,
>(
  endpoint: Endpoint<Params, Body, Result, Query>,
  handler: (
    input: PhoneRequest<Params, Body, Query>,
  ) => Promise<z.input<Result> | Response>,
) {
  return async (route: RouteRequest) => {
    const { phoneNumber } = requireWebUser(route.context);
    assertValid(phoneNumber, "A phone number is required to access cash flow");
    return handle(endpoint, (input: EndpointRequest<Params, Body, Query>) =>
      handler({ ...input, phoneNumber }),
    )(route);
  };
}
