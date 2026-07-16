export const complexities = ["low", "medium", "high", "exceptional"] as const;
export type Complexity = (typeof complexities)[number];

export const confidenceLevels = ["low", "medium", "high"] as const;
export type Confidence = (typeof confidenceLevels)[number];

export const dimensionLevels = ["low", "medium", "high"] as const;
export type DimensionLevel = (typeof dimensionLevels)[number];

export interface TaskInput {
  title: string;
  body: string;
  comments?: string[] | undefined;
  planningContext?: string | undefined;
  sourceId?: string | undefined;
}

export interface TaskDimensions {
  specificationClarity: DimensionLevel;
  branchingFactor: DimensionLevel;
  changeScope: DimensionLevel;
  verificationDifficulty: DimensionLevel;
  failureImpact: DimensionLevel;
  expectedContextSize: DimensionLevel;
}

export interface TaskGrade {
  actionable: boolean;
  taskShape: string | null;
  complexity: Complexity | null;
  confidence: Confidence;
  dimensions: TaskDimensions;
  rationale: string;
  evidence: string[];
}

export interface ModelDefinition {
  id: string;
  pool: string;
  strength: number;
  description: string;
}

export interface Recommendation {
  primary: string;
  fallback: string | null;
  escalation: string | null;
  turnBudget: number;
  escalationTrigger: string | null;
}

export interface RouteDefinition extends Recommendation {}

export type RouteOverride = {
  [Key in keyof RouteDefinition]?: RouteDefinition[Key] | undefined;
};

export interface TaskShapeDefinition {
  id: string;
  description: string;
}

export interface RoutingPolicy {
  schemaVersion: "1";
  id: string;
  version: string;
  description: string;
  taskShapes: TaskShapeDefinition[];
  models: ModelDefinition[];
  defaultRoutes: Record<Complexity, RouteDefinition>;
  routes: Record<string, RouteOverride>;
}

export interface TaskGradeConfig {
  ollama: {
    baseUrl: string;
    model: string;
    timeoutMs: number;
    maxInputCharacters: number;
  };
  policyPath: string | null;
}

export interface ClassificationMetadata {
  provider: "ollama";
  model: string;
  attempts: number;
  durationMs: number;
}

export interface PolicyMetadata {
  id: string;
  version: string;
  digest: string;
}

export interface TaskGradeResult {
  schemaVersion: "1";
  policy: PolicyMetadata;
  classifier: ClassificationMetadata;
  grade: TaskGrade;
  recommendation: Recommendation | null;
}
