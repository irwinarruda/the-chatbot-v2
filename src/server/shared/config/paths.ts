import { join } from "node:path";

export function migrationsDir(): string {
  return join(process.cwd(), "infra", "migrations");
}

export function promptsDir(): string {
  return join(process.cwd(), "templates", "prompts");
}

export function messagesDir(): string {
  return join(process.cwd(), "templates", "messages");
}

export function postsDir(): string {
  return join(process.cwd(), "templates", "posts");
}
