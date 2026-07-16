import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { bundledPolicyPath, recommend, validatePolicy } from "../src/policy.js";
import { routingPolicySchema } from "../src/schemas.js";
import type { RoutingPolicy, TaskGrade } from "../src/types.js";

async function bundledPolicy() {
  return validatePolicy(
    routingPolicySchema.parse(JSON.parse(await readFile(bundledPolicyPath, "utf8"))),
  );
}

const grade: TaskGrade = {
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
  rationale: "The behavior is settled and crosses established layers.",
  evidence: ["Acceptance criteria and validation are explicit."],
};

describe("routing policy", () => {
  it("loads the bundled policy and recommends a complete route", async () => {
    const policy = await bundledPolicy();
    expect(recommend(policy, grade)).toEqual({
      primary: "codex/gpt-5.6-terra/medium",
      fallback: "antigravity-gemini/3.5-flash/medium",
      escalation: "antigravity-claude-gpt/sonnet-4.6/thinking",
      turnBudget: 8,
      escalationTrigger:
        "Escalate if hidden design decisions or repeated cross-layer failures emerge.",
    });
  });

  it("returns no recommendation for a non-actionable task", async () => {
    const policy = await bundledPolicy();
    expect(
      recommend(policy, {
        ...grade,
        actionable: false,
        taskShape: null,
        complexity: null,
      }),
    ).toBeNull();
  });

  it("rejects a fallback from the primary usage pool", async () => {
    const policy = await bundledPolicy();
    const invalid: RoutingPolicy = structuredClone(policy);
    invalid.defaultRoutes.medium.fallback = "codex/gpt-5.6-sol/medium";
    expect(() => validatePolicy(invalid)).toThrow(/different pool/);
  });

  it("rejects a weaker same-pool escalation", async () => {
    const policy = await bundledPolicy();
    const invalid: RoutingPolicy = structuredClone(policy);
    invalid.defaultRoutes.medium.escalation = "codex/gpt-5.6-luna/low";
    expect(() => validatePolicy(invalid)).toThrow(/stronger/);
  });
});
