import { join } from "node:path";

export class Paths {
  static migrationsDir(): string {
    return join(process.cwd(), "infra", "migrations");
  }

  static promptsDir(): string {
    return join(process.cwd(), "templates", "prompts");
  }

  static messagesDir(): string {
    return join(process.cwd(), "templates", "messages");
  }

  static postsDir(): string {
    return join(process.cwd(), "templates", "posts");
  }
}
