import { z } from "zod";

export const ConnectedAppResponseDTO = z.object({
  clientId: z.string().uuid(),
  name: z.string().optional(),
  redirectHosts: z.array(z.string()),
  connectedAt: z.iso.datetime(),
  lastActiveAt: z.iso.datetime(),
});
export type ConnectedAppResponseDTO = z.infer<typeof ConnectedAppResponseDTO>;
export type ConnectedAppDTO = ConnectedAppResponseDTO;

export const ConnectedAppsResponseDTO = z.object({
  apps: z.array(ConnectedAppResponseDTO),
});
export type ConnectedAppsResponseDTO = z.infer<typeof ConnectedAppsResponseDTO>;
