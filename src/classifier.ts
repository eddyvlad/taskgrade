import { loadConfig } from "./config.js";
import { classifyWithOllama } from "./ollama.js";
import { loadPolicy, recommend } from "./policy.js";
import { taskInputSchema } from "./schemas.js";
import type { TaskGradeConfig, TaskGradeResult, TaskInput } from "./types.js";

export interface ClassifyOptions {
  cwd?: string;
  config?: TaskGradeConfig;
}

export async function classifyTask(
  taskInput: TaskInput,
  options: ClassifyOptions = {},
): Promise<TaskGradeResult> {
  const cwd = options.cwd ?? process.cwd();
  const config = options.config ?? (await loadConfig(cwd));
  const input = taskInputSchema.parse(taskInput);
  const serializedLength = JSON.stringify(input).length;
  if (serializedLength > config.ollama.maxInputCharacters) {
    throw new Error(
      `Task input is ${serializedLength} characters; the configured limit is ${config.ollama.maxInputCharacters}.`,
    );
  }

  const { policy, metadata } = await loadPolicy(config.policyPath, cwd);
  const startedAt = performance.now();
  const { grade, attempts } = await classifyWithOllama(input, policy, config);
  return {
    schemaVersion: "1",
    policy: metadata,
    classifier: {
      provider: "ollama",
      model: config.ollama.model,
      attempts,
      durationMs: Math.round(performance.now() - startedAt),
    },
    grade,
    recommendation: recommend(policy, grade),
  };
}
