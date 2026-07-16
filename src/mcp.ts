import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { classifyTask } from "./classifier.js";
import { runDoctor } from "./doctor.js";

export function createTaskGradeServer() {
  const server = new McpServer({
    name: "taskgrade",
    version: "0.1.0",
  });

  server.registerTool(
    "grade_task",
    {
      description:
        "Classify a software implementation task and recommend coding-agent models from the active policy.",
      inputSchema: {
        title: z.string().min(1),
        body: z.string().min(1),
        comments: z.array(z.string()).optional(),
        planningContext: z.string().optional(),
        sourceId: z.string().optional(),
      },
    },
    async (input) => {
      const result = await classifyTask(input);
      const structuredContent = JSON.parse(JSON.stringify(result)) as Record<string, unknown>;
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent,
      };
    },
  );

  server.registerTool(
    "taskgrade_health",
    {
      description: "Check TaskGrade configuration, policy, Ollama, and model availability.",
      inputSchema: {},
    },
    async () => {
      const result = await runDoctor();
      const structuredContent = JSON.parse(JSON.stringify(result)) as Record<string, unknown>;
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        structuredContent,
        isError: !result.ok,
      };
    },
  );

  return server;
}

export async function runMcpServer() {
  const server = createTaskGradeServer();
  const transport = new StdioServerTransport();
  process.on("SIGINT", async () => {
    await server.close();
    process.exit(0);
  });
  await server.connect(transport);
}
