import { z } from "zod";
import { complexities, confidenceLevels, dimensionLevels } from "./types.js";

export const taskInputSchema = z.object({
  title: z.string().trim().min(1).max(500),
  body: z.string().trim().min(1),
  comments: z.array(z.string()).optional(),
  planningContext: z.string().optional(),
  sourceId: z.string().trim().min(1).max(500).optional(),
});

const modelDefinitionSchema = z.object({
  id: z.string().trim().min(1),
  pool: z.string().trim().min(1),
  strength: z.number().int().positive(),
  description: z.string().trim().min(1),
});

const recommendationSchema = z.object({
  primary: z.string().trim().min(1),
  fallback: z.string().trim().min(1).nullable(),
  escalation: z.string().trim().min(1).nullable(),
  turnBudget: z.number().int().positive(),
  escalationTrigger: z.string().trim().min(1).nullable(),
});

const partialRecommendationSchema = recommendationSchema.partial();

export const routingPolicySchema = z.object({
  schemaVersion: z.literal("1"),
  id: z.string().trim().min(1),
  version: z.string().trim().min(1),
  description: z.string().trim().min(1),
  taskShapes: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        description: z.string().trim().min(1),
      }),
    )
    .min(1),
  models: z.array(modelDefinitionSchema).min(1),
  defaultRoutes: z.object({
    low: recommendationSchema,
    medium: recommendationSchema,
    high: recommendationSchema,
    exceptional: recommendationSchema,
  }),
  routes: z.record(z.string(), partialRecommendationSchema),
});

export const taskGradeConfigSchema = z.object({
  ollama: z.object({
    baseUrl: z.url(),
    model: z.string().trim().min(1),
    timeoutMs: z.number().int().positive(),
    maxInputCharacters: z.number().int().positive(),
  }),
  policyPath: z.string().trim().min(1).nullable(),
});

export const taskGradeConfigFileSchema = z.object({
  ollama: taskGradeConfigSchema.shape.ollama.partial().optional(),
  policyPath: taskGradeConfigSchema.shape.policyPath.optional(),
});

export function createTaskGradeSchema(taskShapes: string[]) {
  return z
    .object({
      actionable: z.boolean(),
      taskShape: z.string().nullable(),
      complexity: z.enum(complexities).nullable(),
      confidence: z.enum(confidenceLevels),
      dimensions: z.object({
        specificationClarity: z.enum(dimensionLevels),
        branchingFactor: z.enum(dimensionLevels),
        changeScope: z.enum(dimensionLevels),
        verificationDifficulty: z.enum(dimensionLevels),
        failureImpact: z.enum(dimensionLevels),
        expectedContextSize: z.enum(dimensionLevels),
      }),
      rationale: z.string().trim().min(1).max(1000),
      evidence: z.array(z.string().trim().min(1).max(500)).max(6),
    })
    .superRefine((grade, context) => {
      if (!grade.actionable) {
        if (grade.taskShape !== null || grade.complexity !== null) {
          context.addIssue({
            code: "custom",
            message: "Non-actionable tasks must have null taskShape and complexity.",
          });
        }
        return;
      }

      if (grade.taskShape === null || !taskShapes.includes(grade.taskShape)) {
        context.addIssue({
          code: "custom",
          message: `taskShape must be one of: ${taskShapes.join(", ")}.`,
          path: ["taskShape"],
        });
      }

      if (grade.complexity === null) {
        context.addIssue({
          code: "custom",
          message: "Actionable tasks require a complexity.",
          path: ["complexity"],
        });
      }
    });
}

export function createOllamaJsonSchema(taskShapes: string[]) {
  const level = { type: "string", enum: dimensionLevels };
  return {
    type: "object",
    additionalProperties: false,
    required: [
      "actionable",
      "taskShape",
      "complexity",
      "confidence",
      "dimensions",
      "rationale",
      "evidence",
    ],
    properties: {
      actionable: { type: "boolean" },
      taskShape: { type: ["string", "null"], enum: [...taskShapes, null] },
      complexity: { type: ["string", "null"], enum: [...complexities, null] },
      confidence: { type: "string", enum: confidenceLevels },
      dimensions: {
        type: "object",
        additionalProperties: false,
        required: [
          "specificationClarity",
          "branchingFactor",
          "changeScope",
          "verificationDifficulty",
          "failureImpact",
          "expectedContextSize",
        ],
        properties: {
          specificationClarity: level,
          branchingFactor: level,
          changeScope: level,
          verificationDifficulty: level,
          failureImpact: level,
          expectedContextSize: level,
        },
      },
      rationale: { type: "string", minLength: 1, maxLength: 1000 },
      evidence: {
        type: "array",
        maxItems: 6,
        items: { type: "string", minLength: 1, maxLength: 500 },
      },
    },
  };
}
