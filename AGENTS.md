# The Chatbot

A personal assistant on WhatsApp and the web, in one TanStack Start app. A feature is one folder, `src/modules/<feature>`: `domain` and `contracts` are pure and shared by both sides, `server` is its backend and `client` its web app. `src/server` and `src/client` are the two hosts that wire the features together, and `src/routes.ts` maps every URL. `src/modules/todos` shows a feature end to end.

Structure and style are enforced, not described: `biome.json` and `infra/biome` say what each folder may hold and import, and the message of a failed check says where the code goes instead.

## Before you say it works

`bun run check:fix`, `bun run typecheck`, `bun run test`, `bun run test:ui` and `bun run gates` pass. `test` needs the local PostgreSQL; `test:unit` does not. `bun run dev:mock` opens the web app on demo data, with no backend.

## What no check can tell you

- Create a migration with `bun run migrate:create -- <name>`, then edit the file it makes.
- Something new the user can do on the web also gets an external MCP tool in the same change, marked `isExternalOnly` unless the chat needs it too. Credentials, sign-in and account deletion never do.
- One person uses this in production. Skip backward compatibility and prefer direct migrations, but never lose their data. Sessions, tokens and connection state are disposable.
- Touch production (deploy, promote, migrate, roll back) only when asked. Never print or commit a value from `.env.production`.
- `templates/prompts` go to the models word for word, and `skills/` is published to users.
- Commits follow Conventional Commits, without a co-author trailer.
- A pull request has one commit: squash the branch before merging it. Keep more only when each one has a clear reason to stand alone.
