import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTaskGradeServer } from "../src/mcp.js";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MCP server", () => {
  it("exposes health and grading tools", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request) => {
        const value = String(url);
        if (value.endsWith("/api/tags")) {
          return new Response(
            JSON.stringify({ models: [{ name: "qwen3.5:9b", model: "qwen3.5:9b" }] }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            message: {
              content: JSON.stringify({
                actionable: true,
                taskShape: "mechanical",
                complexity: "low",
                confidence: "high",
                dimensions: {
                  specificationClarity: "high",
                  branchingFactor: "low",
                  changeScope: "low",
                  verificationDifficulty: "low",
                  failureImpact: "low",
                  expectedContextSize: "low",
                },
                rationale: "The edit is explicit and directly verifiable.",
                evidence: ["The task requests a narrow textual correction."],
              }),
            },
          }),
          { status: 200 },
        );
      }),
    );

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const server = createTaskGradeServer();
    const client = new Client({ name: "taskgrade-test", version: "1.0.0" });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const tools = await client.listTools();
    expect(tools.tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(["grade_task", "taskgrade_health"]),
    );

    const result = await client.callTool({
      name: "grade_task",
      arguments: { title: "Fix typo", body: "Correct one word in the README." },
    });
    expect(result.structuredContent).toMatchObject({
      recommendation: { primary: "codex/gpt-5.6-luna/low" },
    });

    await client.close();
    await server.close();
  });
});
