import { loadConfig } from "./config.js";
import { assertModelAvailable, listOllamaModels } from "./ollama.js";
import { loadPolicy } from "./policy.js";
import type { TaskGradeConfig } from "./types.js";

export interface DoctorResult {
  ok: boolean;
  checks: {
    configuration: { ok: boolean; detail: string };
    policy: { ok: boolean; detail: string };
    ollama: { ok: boolean; detail: string };
    model: { ok: boolean; detail: string };
  };
}

export async function runDoctor(
  cwd = process.cwd(),
  suppliedConfig?: TaskGradeConfig,
): Promise<DoctorResult> {
  const result: DoctorResult = {
    ok: false,
    checks: {
      configuration: { ok: false, detail: "Not checked." },
      policy: { ok: false, detail: "Not checked." },
      ollama: { ok: false, detail: "Not checked." },
      model: { ok: false, detail: "Not checked." },
    },
  };

  let config: TaskGradeConfig;
  try {
    config = suppliedConfig ?? (await loadConfig(cwd));
    result.checks.configuration = { ok: true, detail: "Configuration is valid." };
  } catch (error) {
    result.checks.configuration.detail = (error as Error).message;
    return result;
  }

  try {
    const { metadata, path } = await loadPolicy(config.policyPath, cwd);
    result.checks.policy = {
      ok: true,
      detail: `${metadata.id}@${metadata.version} (${path})`,
    };
  } catch (error) {
    result.checks.policy.detail = (error as Error).message;
  }

  try {
    const models = await listOllamaModels(config);
    result.checks.ollama = {
      ok: true,
      detail: `Ollama is reachable at ${config.ollama.baseUrl}; ${new Set(models).size} model entries found.`,
    };
    try {
      await assertModelAvailable(config);
      result.checks.model = {
        ok: true,
        detail: `${config.ollama.model} is installed.`,
      };
    } catch (error) {
      result.checks.model.detail = (error as Error).message;
    }
  } catch (error) {
    result.checks.ollama.detail = (error as Error).message;
  }

  result.ok = Object.values(result.checks).every((check) => check.ok);
  return result;
}
