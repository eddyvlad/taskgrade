import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { routingPolicySchema } from "./schemas.js";
import type {
  Complexity,
  Recommendation,
  RouteDefinition,
  RoutingPolicy,
  TaskGrade,
} from "./types.js";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const bundledPolicyPath = resolve(packageRoot, "policies", "coding-agents-2026-07.json");

function validateRecommendation(
  policy: RoutingPolicy,
  recommendation: RouteDefinition,
  label: string,
) {
  const models = new Map(policy.models.map((model) => [model.id, model]));
  const primary = models.get(recommendation.primary);
  if (!primary) {
    throw new Error(`${label} references unknown primary model ${recommendation.primary}.`);
  }

  if (recommendation.fallback) {
    const fallback = models.get(recommendation.fallback);
    if (!fallback) {
      throw new Error(`${label} references unknown fallback model ${recommendation.fallback}.`);
    }
    if (fallback.pool === primary.pool) {
      throw new Error(`${label} fallback must use a different pool from the primary.`);
    }
  }

  if (recommendation.escalation) {
    const escalation = models.get(recommendation.escalation);
    if (!escalation) {
      throw new Error(`${label} references unknown escalation model ${recommendation.escalation}.`);
    }
    if (escalation.pool === primary.pool && escalation.strength <= primary.strength) {
      throw new Error(`${label} same-pool escalation must be stronger than the primary.`);
    }
    if (!recommendation.escalationTrigger) {
      throw new Error(`${label} requires an escalation trigger.`);
    }
  } else if (recommendation.escalationTrigger) {
    throw new Error(`${label} cannot define an escalation trigger without an escalation model.`);
  }
}

export function validatePolicy(policy: RoutingPolicy): RoutingPolicy {
  const shapeIds = policy.taskShapes.map((shape) => shape.id);
  if (new Set(shapeIds).size !== shapeIds.length) {
    throw new Error("Policy task shape IDs must be unique.");
  }
  const modelIds = policy.models.map((model) => model.id);
  if (new Set(modelIds).size !== modelIds.length) {
    throw new Error("Policy model IDs must be unique.");
  }

  for (const [complexity, route] of Object.entries(policy.defaultRoutes)) {
    validateRecommendation(policy, route, `defaultRoutes.${complexity}`);
  }

  for (const [key, override] of Object.entries(policy.routes)) {
    const [shape, complexity, extra] = key.split(":");
    if (
      extra ||
      !shapeIds.includes(shape ?? "") ||
      !["low", "medium", "high", "exceptional"].includes(complexity ?? "")
    ) {
      throw new Error(`Invalid route key ${key}; expected <task-shape>:<complexity>.`);
    }
    const merged = {
      ...policy.defaultRoutes[complexity as Complexity],
      ...override,
    } as RouteDefinition;
    validateRecommendation(policy, merged, `routes.${key}`);
  }

  return policy;
}

export async function loadPolicy(policyPath: string | null, cwd = process.cwd()) {
  const resolvedPath = policyPath ? resolve(cwd, policyPath) : bundledPolicyPath;
  const raw = await readFile(resolvedPath, "utf8");
  const policy = validatePolicy(routingPolicySchema.parse(JSON.parse(raw)));
  return {
    policy,
    metadata: {
      id: policy.id,
      version: policy.version,
      digest: createHash("sha256").update(raw).digest("hex"),
    },
    path: resolvedPath,
  };
}

export function recommend(policy: RoutingPolicy, grade: TaskGrade): Recommendation | null {
  if (!grade.actionable || grade.taskShape === null || grade.complexity === null) {
    return null;
  }

  const key = `${grade.taskShape}:${grade.complexity}`;
  const route = {
    ...policy.defaultRoutes[grade.complexity],
    ...policy.routes[key],
  } as RouteDefinition;
  validateRecommendation(policy, route, `resolved route ${key}`);
  return route;
}
