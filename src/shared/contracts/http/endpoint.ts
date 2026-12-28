import type { z } from "zod";

export const HttpMethod = {
  Get: "GET",
  Post: "POST",
  Put: "PUT",
  Patch: "PATCH",
  Delete: "DELETE",
} as const;
export type HttpMethod = ValueOf<typeof HttpMethod>;

export interface Endpoint<
  Params extends z.ZodType = z.ZodType,
  Body extends z.ZodType = z.ZodType,
  Result extends z.ZodType = z.ZodType,
  Query extends z.ZodType = z.ZodType,
> {
  method: HttpMethod;
  path: string;
  params?: Params;
  query?: Query;
  body?: Body;
  result?: Result;
  status?: number;
}

export function defineEndpoint<
  Params extends z.ZodType = z.ZodVoid,
  Body extends z.ZodType = z.ZodVoid,
  Result extends z.ZodType = z.ZodVoid,
  Query extends z.ZodType = z.ZodVoid,
>(endpoint: Endpoint<Params, Body, Result, Query>) {
  return endpoint;
}
