import { z } from "zod";
import { AppLoginChallengePattern } from "~/modules/identity/domain/google-auth";

export const StartAppGoogleLoginRequestDTO = z.object({
  challenge: z.string().regex(AppLoginChallengePattern),
});

export type StartAppGoogleLoginRequestDTO = z.infer<
  typeof StartAppGoogleLoginRequestDTO
>;
