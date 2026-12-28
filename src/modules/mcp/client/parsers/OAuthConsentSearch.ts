import { z } from "zod";

const OAuthConsentSearch = z.object({
  request: z.string().max(8000).catch(""),
});
type OAuthConsentSearch = z.infer<typeof OAuthConsentSearch>;

export function normalizeOAuthConsentSearch(
  search: Record<string, unknown>,
): OAuthConsentSearch {
  return OAuthConsentSearch.parse({ request: search.request });
}
