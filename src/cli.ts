#!/usr/bin/env node

import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { access, copyFile, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { classifyTask } from "./classifier.js";
import { defaultConfig, loadConfig } from "./config.js";
import { runDoctor } from "./doctor.js";
import { runMcpServer } from "./mcp.js";
import { OllamaError } from "./ollama.js";
import { bundledPolicyPath } from "./policy.js";

const exitCodes = {
  usage: 2,
  configuration: 3,
  ollama: 4,
  classifier: 5,
} as const;

function printHelp() {
  process.stdout.write(`TaskGrade — local task classification for coding-agent model selection

Usage:
  taskgrade init [--force]
  taskgrade setup [--model <name>]
  taskgrade doctor [--json]
  taskgrade classify [file] [--json]
  taskgrade mcp
  taskgrade --help

Environment:
  TASKGRADE_OLLAMA_URL
  TASKGRADE_MODEL
  TASKGRADE_TIMEOUT_MS
  TASKGRADE_MAX_INPUT_CHARACTERS
  TASKGRADE_POLICY_PATH
`);
}

function hasFlag(args: string[], flag: string) {
  return args.includes(flag);
}

function optionValue(args: string[], option: string): string | undefined {
  const index = args.indexOf(option);
  if (index === -1) {
    return undefined;
  }
  const value = args[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`${option} requires a value.`);
  }
  return value;
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function initCommand(args: string[]) {
  const destination = resolve(process.cwd(), "taskgrade.config.json");
  if (!hasFlag(args, "--force")) {
    try {
      await access(destination, constants.F_OK);
      throw new Error(`${destination} already exists; use --force to replace it.`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  const policyDestination = resolve(process.cwd(), "taskgrade.policy.json");
  if (!hasFlag(args, "--force")) {
    try {
      await access(policyDestination, constants.F_OK);
      throw new Error(`${policyDestination} already exists; use --force to replace it.`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }
  await copyFile(bundledPolicyPath, policyDestination);
  const config = {
    ...defaultConfig,
    policyPath: basename(policyDestination),
  };
  await writeFile(destination, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  process.stdout.write(`Created ${destination}\nCreated ${policyDestination}\n`);
}

async function setupCommand(args: string[]) {
  const model = optionValue(args, "--model");
  const config = await loadConfig(process.cwd(), {
    ...(model ? { model } : {}),
  });
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn("ollama", ["pull", config.ollama.model], { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) {
        resolvePromise();
      } else {
        reject(new Error(`ollama pull exited with status ${code ?? "unknown"}.`));
      }
    });
  });
}

async function classifyCommand(args: string[]) {
  const positional = args.filter((argument, index) => {
    if (argument === "--json") {
      return false;
    }
    return index === 0 || args[index - 1] !== "--model";
  });
  const file = positional.find((argument) => !argument.startsWith("--"));
  const content = file ? await readFile(resolve(process.cwd(), file), "utf8") : await readStdin();
  const title = file ? basename(file) : "stdin task";
  const result = await classifyTask({ title, body: content });

  if (hasFlag(args, "--json")) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  process.stdout.write(`Task shape: ${result.grade.taskShape ?? "none"}\n`);
  process.stdout.write(`Complexity: ${result.grade.complexity ?? "none"}\n`);
  process.stdout.write(`Confidence: ${result.grade.confidence}\n`);
  process.stdout.write(`Primary: ${result.recommendation?.primary ?? "none"}\n`);
  if (result.recommendation?.fallback) {
    process.stdout.write(`Fallback: ${result.recommendation.fallback}\n`);
  }
  if (result.recommendation?.escalation) {
    process.stdout.write(`Escalation: ${result.recommendation.escalation}\n`);
  }
  process.stdout.write(`Rationale: ${result.grade.rationale}\n`);
}

async function doctorCommand(args: string[]) {
  const result = await runDoctor();
  if (hasFlag(args, "--json")) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    for (const [name, check] of Object.entries(result.checks)) {
      process.stdout.write(`${check.ok ? "PASS" : "FAIL"} ${name}: ${check.detail}\n`);
    }
  }
  if (!result.ok) {
    process.exitCode = exitCodes.ollama;
  }
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === "--help" || command === "-h" || command === "help") {
    printHelp();
    return;
  }

  switch (command) {
    case "init":
      await initCommand(args);
      break;
    case "setup":
      await setupCommand(args);
      break;
    case "doctor":
      await doctorCommand(args);
      break;
    case "classify":
      await classifyCommand(args);
      break;
    case "mcp":
      await runMcpServer();
      break;
    default:
      printHelp();
      process.exitCode = exitCodes.usage;
  }
}

main().catch((error: unknown) => {
  process.stderr.write(`TaskGrade failed: ${(error as Error).message}\n`);
  if (error instanceof OllamaError) {
    process.exitCode = error.kind === "response" ? exitCodes.classifier : exitCodes.ollama;
  } else if ((error as Error).name === "ZodError") {
    process.exitCode = exitCodes.configuration;
  } else {
    process.exitCode = exitCodes.configuration;
  }
});
