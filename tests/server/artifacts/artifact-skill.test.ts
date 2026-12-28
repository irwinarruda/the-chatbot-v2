import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { ARTIFACT_MAX_SOURCE_BYTES } from "~/modules/artifacts/domain/artifact-limits";
import { compileArtifactHtml } from "~/modules/artifacts/server/utils/artifact-html-compiler";

const root = path.resolve(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const skill = read("skills/the-chatbot-artifact/SKILL.md");
const publish = read("skills/the-chatbot-artifact/scripts/publish.mjs");
const config = read("skills/the-chatbot-artifact/scripts/config.mjs");

describe("the published artifact skill matches the server", () => {
  test("names every design token the page defines, and no other", async () => {
    const { html } = await compileArtifactHtml("<p>a</p>", "Tokens");
    const defined = new Set(html.match(/--artifact-[a-z]+(?=:)/g));
    expect(new Set(skill.match(/--artifact-[a-z]+/g))).toEqual(defined);
  });

  test("lists only code languages the server highlights", async () => {
    const line = /Available code languages are (.+?), including/.exec(skill);
    const languages = [...(line?.[1] ?? "").matchAll(/`([a-z]+)`/g)].map(
      (match) => match[1],
    );
    expect(languages).toHaveLength(13);
    const sample = '+ "a": 1\n# select b\n<p class="c">{x}</p>';
    const colors = async (language: string) => {
      const { html } = await compileArtifactHtml(
        `<pre><code class="language-${language}">${sample.replaceAll("<", "&lt;")}</code></pre>`,
        language,
      );
      return new Set(html.match(/<span style="color:[^"]+"/g)).size;
    };
    expect(await colors("unknown")).toBeLessThanOrEqual(1);
    for (const language of languages) {
      expect(await colors(language), language).toBeGreaterThan(1);
    }
  });

  test("shares the size limit, the token format and the config path", () => {
    const limit = /MAX_SOURCE_BYTES = ([\d_]+)/.exec(publish)?.[1];
    expect(Number(limit?.replaceAll("_", ""))).toBe(ARTIFACT_MAX_SOURCE_BYTES);
    const token = /TOKEN_PATTERN = (\/.+\/);/.exec(config)?.[1] ?? "missing";
    expect(
      read("src/modules/artifacts/server/services/artifact.service.ts"),
    ).toContain(`UPLOAD_TOKEN_PATTERN = ${token};`);
    const label = /CONFIG_LABEL = "([^"]+)"/.exec(config)?.[1] ?? "missing";
    expect(
      read(
        "src/modules/artifacts/client/screens/ArtifactsScreen/UploadTokenCard.tsx",
      ),
    ).toContain(`"${label}"`);
  });
});
