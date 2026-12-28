import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { PostLoader } from "~/server/shared/http/utils/post-loader";
import { resolvePrefs } from "~/shared/contracts/http/prefs-cookie";

export const loadPrivacyContent = createServerFn({ method: "GET" }).handler(
  async () => {
    const request = getRequest();
    const cookieHeader = request.headers.get("cookie") ?? "";
    const prefs = resolvePrefs(cookieHeader);
    return PostLoader.getPost("privacy-policy", prefs.locale);
  },
);
