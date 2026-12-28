import { ConnectedAppsResponseDTO } from "~/modules/mcp/contracts/http/connected-app";
import { connectedAppEndpoints } from "~/modules/mcp/contracts/http/connected-app-endpoints";
import { toConnectedAppsResponse } from "~/modules/mcp/contracts/http/connected-app-mapper";

const idClient = "d8749e8c-57a9-4b9c-b6f7-392238f63312";

describe("connected app contracts", () => {
  test("list each address of an app once, by the host that gets the access", () => {
    const response = toConnectedAppsResponse([
      {
        idClient,
        name: "Claude",
        redirectUris: [
          "https://claude.ai/api/mcp/auth_callback",
          "https://claude.ai/other",
          "https://claude.ai@attacker.example/callback",
          "http://127.0.0.1:33418/callback",
        ],
        connectedAt: new Date("2026-12-01T12:00:00.000Z"),
        lastActiveAt: new Date("2026-12-02T12:00:00.000Z"),
      },
    ]);

    expect(ConnectedAppsResponseDTO.parse(response)).toEqual({
      apps: [
        {
          clientId: idClient,
          name: "Claude",
          redirectHosts: ["claude.ai", "attacker.example", "127.0.0.1:33418"],
          connectedAt: "2026-12-01T12:00:00.000Z",
          lastActiveAt: "2026-12-02T12:00:00.000Z",
        },
      ],
    });
  });

  test("revoke one app by its client id", () => {
    const { params } = connectedAppEndpoints.revoke;
    expect(params?.safeParse({ clientId: idClient }).success).toBe(true);
    expect(params?.safeParse({ clientId: "all" }).success).toBe(false);
  });
});
