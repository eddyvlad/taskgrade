import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("configuration", () => {
  it("applies CLI overrides over environment and file values", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "taskgrade-config-"));
    await writeFile(
      join(cwd, "taskgrade.config.json"),
      JSON.stringify({
        ollama: {
          baseUrl: "http://file.example",
          model: "file-model",
          timeoutMs: 10,
          maxInputCharacters: 100,
        },
        policyPath: "file-policy.json",
      }),
    );

    const config = await loadConfig(
      cwd,
      { model: "cli-model", timeoutMs: 30 },
      {
        TASKGRADE_OLLAMA_URL: "http://env.example",
        TASKGRADE_MODEL: "env-model",
        TASKGRADE_TIMEOUT_MS: "20",
        TASKGRADE_POLICY_PATH: "env-policy.json",
      },
    );

    expect(config).toMatchObject({
      ollama: {
        baseUrl: "http://env.example",
        model: "cli-model",
        timeoutMs: 30,
        maxInputCharacters: 100,
      },
      policyPath: "env-policy.json",
    });
  });

  it("rejects invalid numeric environment values", async () => {
    await expect(loadConfig(process.cwd(), {}, { TASKGRADE_TIMEOUT_MS: "zero" })).rejects.toThrow(
      /positive integer/,
    );
  });
});
