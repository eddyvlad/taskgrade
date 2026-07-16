#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { classifyTask } from "./classifier.js";

interface EvaluationCase {
  id: string;
  title: string;
  body: string;
  expectedTaskShape: string | null;
  expectedComplexity: string | null;
}

const path = resolve(process.argv[2] ?? "test/fixtures/evaluation.json");
const cases = JSON.parse(await readFile(path, "utf8")) as EvaluationCase[];
let matches = 0;

for (const testCase of cases) {
  const result = await classifyTask({ title: testCase.title, body: testCase.body });
  const matched =
    result.grade.taskShape === testCase.expectedTaskShape &&
    result.grade.complexity === testCase.expectedComplexity;
  matches += Number(matched);
  process.stdout.write(
    `${matched ? "PASS" : "FAIL"} ${testCase.id}: ${result.grade.taskShape}/${result.grade.complexity}\n`,
  );
}

process.stdout.write(`Matched ${matches}/${cases.length} reviewed cases.\n`);
process.exitCode = matches === cases.length ? 0 : 1;
