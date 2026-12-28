import { defineEndpoint } from "~/shared/contracts/http/endpoint";
import { CurrentUserResponseDTO } from "./identity";

export const sessionEndpoints = {
  getCurrentUser: defineEndpoint({
    method: "GET",
    path: "/api/v1/web/auth/me",
    result: CurrentUserResponseDTO,
  }),
  logout: defineEndpoint({
    method: "POST",
    path: "/api/v1/web/auth/logout",
  }),
};
