import { buildSystemPrompt, buildUserPrompt } from "./prompt.js";
import { createOllamaJsonSchema, createTaskGradeSchema } from "./schemas.js";
import type { RoutingPolicy, TaskGrade, TaskGradeConfig, TaskInput } from "./types.js";

interface OllamaChatResponse {
  message?: {
    content?: string;
  };
}

interface OllamaTagsResponse {
  models?: Array<{ name?: string; model?: string }>;
}

export class OllamaError extends Error {
  constructor(
    message: string,
    readonly kind: "connection" | "timeout" | "response" | "model",
  ) {
    super(message);
    this.name = "OllamaError";
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      throw new OllamaError(`Ollama request timed out after ${timeoutMs}ms.`, "timeout");
    }
    throw new OllamaError(`Unable to reach Ollama: ${(error as Error).message}`, "connection");
  } finally {
    clearTimeout(timer);
  }
}

export async function listOllamaModels(config: TaskGradeConfig): Promise<string[]> {
  const response = await fetchWithTimeout(
    `${config.ollama.baseUrl.replace(/\/$/, "")}/api/tags`,
    { headers: { accept: "application/json" } },
    config.ollama.timeoutMs,
  );
  if (!response.ok) {
    throw new OllamaError(`Ollama returned HTTP ${response.status} for /api/tags.`, "response");
  }
  const body = (await response.json()) as OllamaTagsResponse;
  return (body.models ?? [])
    .flatMap((model) => [model.name, model.model])
    .filter((name): name is string => Boolean(name));
}

export async function assertModelAvailable(config: TaskGradeConfig): Promise<void> {
  const models = await listOllamaModels(config);
  const requested = config.ollama.model;
  const requestedBase = requested.replace(/:latest$/, "");
  if (
    !models.some((model) => model === requested || model.replace(/:latest$/, "") === requestedBase)
  ) {
    throw new OllamaError(
      `Ollama model ${requested} is not installed. Run: taskgrade setup --model ${requested}`,
      "model",
    );
  }
}

async function callOllama(
  input: TaskInput,
  policy: RoutingPolicy,
  config: TaskGradeConfig,
  repairMessage?: string,
): Promise<string> {
  const response = await fetchWithTimeout(
    `${config.ollama.baseUrl.replace(/\/$/, "")}/api/chat`,
    {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        model: config.ollama.model,
        stream: false,
        think: false,
        format: createOllamaJsonSchema(policy.taskShapes.map((shape) => shape.id)),
        options: { temperature: 0 },
        messages: [
          { role: "system", content: buildSystemPrompt(policy) },
          { role: "user", content: buildUserPrompt(input) },
          ...(repairMessage
            ? [
                {
                  role: "user",
                  content: `Your previous response was invalid: ${repairMessage}. Return a corrected object.`,
                },
              ]
            : []),
        ],
      }),
    },
    config.ollama.timeoutMs,
  );

  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new OllamaError(
      `Ollama returned HTTP ${response.status}${detail ? `: ${detail}` : ""}.`,
      "response",
    );
  }
  const body = (await response.json()) as OllamaChatResponse;
  const content = body.message?.content;
  if (!content) {
    throw new OllamaError("Ollama returned no message content.", "response");
  }
  return content;
}

export async function classifyWithOllama(
  input: TaskInput,
  policy: RoutingPolicy,
  config: TaskGradeConfig,
): Promise<{ grade: TaskGrade; attempts: number }> {
  const schema = createTaskGradeSchema(policy.taskShapes.map((shape) => shape.id));
  let validationMessage: string | undefined;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const content = await callOllama(input, policy, config, validationMessage);
    try {
      const parsed = schema.safeParse(JSON.parse(content));
      if (parsed.success) {
        return { grade: parsed.data, attempts: attempt };
      }
      validationMessage = parsed.error.issues.map((issue) => issue.message).join("; ");
    } catch (error) {
      validationMessage = `invalid JSON: ${(error as Error).message}`;
    }
  }

  throw new OllamaError(
    `Ollama returned invalid classifier output after one repair attempt: ${validationMessage}`,
    "response",
  );
}
