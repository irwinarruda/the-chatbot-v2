import { createMiddleware } from "@tanstack/react-start";
import { enforceWebRequestSecurity } from "~/server/shared/http/utils/web-request-security";

export const webRequestSecurityMiddleware = createMiddleware({
  type: "request",
}).server(async ({ next, request }) => {
  enforceWebRequestSecurity(request);
  return next();
});
