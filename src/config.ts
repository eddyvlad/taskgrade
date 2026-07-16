import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { taskGradeConfigFileSchema, taskGradeConfigSchema } from "./schemas.js";
import type { TaskGradeConfig } from "./types.js";

export const defaultConfig: TaskGradeConfig = {
  ollama: {
    baseUrl: "http://127.0.0.1:11434",
    model: "qwen3.5:9b",
    timeoutMs: 120_000,
    maxInputCharacters: 60_000,
  },
  policyPath: null,
};

type ConfigOverrides = Partial<{
  baseUrl: string;
  model: string;
  timeoutMs: number;
  maxInputCharacters: number;
  policyPath: string | null;
}>;

function parsePositiveInteger(value: string | undefined, name: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`);
  }
  return parsed;
}

export async function loadConfig(
  cwd = process.cwd(),
  overrides: ConfigOverrides = {},
  environment: NodeJS.ProcessEnv = process.env,
): Promise<TaskGradeConfig> {
  const configPath = resolve(cwd, "taskgrade.config.json");
  let fileConfig: unknown = {};
  try {
    fileConfig = JSON.parse(await readFile(configPath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error(`Unable to read ${configPath}: ${(error as Error).message}`);
    }
  }

  const parsedFile = taskGradeConfigFileSchema.parse(fileConfig);
  const envTimeout = parsePositiveInteger(environment.TASKGRADE_TIMEOUT_MS, "TASKGRADE_TIMEOUT_MS");
  const envMaxInput = parsePositiveInteger(
    environment.TASKGRADE_MAX_INPUT_CHARACTERS,
    "TASKGRADE_MAX_INPUT_CHARACTERS",
  );

  return taskGradeConfigSchema.parse({
    ollama: {
      ...defaultConfig.ollama,
      ...parsedFile.ollama,
      ...(environment.TASKGRADE_OLLAMA_URL ? { baseUrl: environment.TASKGRADE_OLLAMA_URL } : {}),
      ...(environment.TASKGRADE_MODEL ? { model: environment.TASKGRADE_MODEL } : {}),
      ...(envTimeout ? { timeoutMs: envTimeout } : {}),
      ...(envMaxInput ? { maxInputCharacters: envMaxInput } : {}),
      ...(overrides.baseUrl ? { baseUrl: overrides.baseUrl } : {}),
      ...(overrides.model ? { model: overrides.model } : {}),
      ...(overrides.timeoutMs ? { timeoutMs: overrides.timeoutMs } : {}),
      ...(overrides.maxInputCharacters ? { maxInputCharacters: overrides.maxInputCharacters } : {}),
    },
    policyPath:
      overrides.policyPath ??
      environment.TASKGRADE_POLICY_PATH ??
      parsedFile.policyPath ??
      defaultConfig.policyPath,
  });
}
