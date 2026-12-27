---
name: production-release
description: Test the current working tree against production, release or roll back The Chatbot, or inspect and apply production migrations. Use only when the user asks to touch production.
---

# Production release

`bun run production:release` does the work: `inspect`, `deploy`, `migrations status|up`, `promote`, `rollback`, `status`. It deploys this exact working tree, committed or not, as a candidate without a domain, and promotes only that candidate. No commit or push is needed. Three things it cannot decide for you.

## What the user authorized

"Test this in production" or "deploy my local changes in production" allows the candidate, not the promotion. "Ship it", "promote", "make it live" or "deploy to production" allows the promotion, once the candidate passes. When unsure which one was meant, ask. Applying a migration needs its own yes. None of them allows a commit or a push.

## Which class it is

The script blocks `--class code-only` only when a migration file changed. It is still `database-change` when the code needs a schema production does not have, rewrites or reinterprets saved data, writes what the live version cannot read, or switches a provider, credential or queue for good. When in doubt, `database-change`.

`--database-ready` is your word that:

- the migration was run up, down and up again locally, and a test shows the user's data survives it;
- the live version and the candidate both work after each step below;
- the way back is written down. A Vercel rollback does not roll back PostgreSQL.

The script does not check the order. To add to the schema: deploy the candidate, apply the migration through it (`migrations status`, then `migrations up`), check that the live version and the candidate both work, then promote. To remove from it: promote the code that no longer needs it, apply the migration, then check again.

A change that breaks the live version at once cannot be tested first. Stop and ask for a maintenance window, with a restored backup as proof.

## Whether it works

`Ready` on Vercel proves nothing. Open the candidate in a browser, signed in with `scripts/create-browser-auth-cookie.mjs`, and use the workflow that changed. The candidate is also behind Vercel's own protection: send `VERCEL_AUTOMATION_BYPASS_SECRET` in the `x-vercel-protection-bypass` header. For UI, check desktop and phone. Do it again on the real domain after promoting. If you cannot, stop and say so.

Secrets come from the ignored `.env.production`. Never print one or ask for one in chat.

Report the class and why, the candidate URL, what you saw in the browser, the migrations applied, and whether the way back is still safe.
