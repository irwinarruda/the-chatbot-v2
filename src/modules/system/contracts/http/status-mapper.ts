import type { Status } from "~/modules/system/domain/status";
import { StatusResponseDTO } from "./status";

export function toStatusResponse(status: Status): StatusResponseDTO {
  return StatusResponseDTO.parse({
    ...status,
    updatedAt: status.updatedAt.toISOString(),
  });
}
