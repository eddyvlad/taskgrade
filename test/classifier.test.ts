import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyTask } from "../src/classifier.js";
import type { TaskGradeConfig } from "../src/types.js";

const config: TaskGradeConfig = {
  ollama: {
    baseUrl: "http://ollama.test",
    model: "qwen3.5:9b",
    timeoutMs: 1000,
    maxInputCharacters: 1000,
  },
  policyPath: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("classification engine", () => {
  it("combines the grade with a deterministic recommendation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            message: {
              content: JSON.stringify({
                actionable: true,
                taskShape: "well-specified-feature",
                complexity: "medium",
                confidence: "high",
                dimensions: {
                  specificationClarity: "high",
                  branchingFactor: "low",
                  changeScope: "medium",
                  verificationDifficulty: "medium",
                  failureImpact: "low",
                  expectedContextSize: "medium",
                },
                rationale: "The task is decision-complete.",
                evidence: ["It provides explicit acceptance criteria."],
              }),
            },
          }),
          { status: 200 },
        ),
      ),
    );

    const result = await classifyTask(
      { title: "Add field", body: "Add a settled field through storage, API, and UI." },
      { config },
    );
    expect(result.recommendation?.primary).toBe("codex/gpt-5.6-terra/medium");
    expect(result.policy.digest).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects oversized inputs without truncating them", async () => {
    await expect(
      classifyTask({ title: "Large task", body: "x".repeat(2000) }, { config }),
    ).rejects.toThrow(/configured limit/);
  });
});
