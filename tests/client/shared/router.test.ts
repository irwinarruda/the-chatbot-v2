import { getRouter as getMockRouter } from "~/client/mock/router";
import { getRouter } from "~/router";

describe.each([
  ["the app", getRouter],
  ["mock mode", getMockRouter],
])("the router of %s", (_, createAppRouter) => {
  function matchedRoute(path: string) {
    const [, , foundRoute] = createAppRouter().getMatchedRoutes(path);
    return foundRoute?.id;
  }

  test("matches a path by its exact casing, like the auth and CSRF checks", () => {
    expect(matchedRoute("/api/v1/web/todos")).toBe("/api/v1/web/todos");
    expect(matchedRoute("/API/v1/web/todos")).toBeUndefined();
    expect(matchedRoute("/api/v1/WEB/todos")).toBeUndefined();
  });
});
