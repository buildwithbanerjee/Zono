#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { analyzeSource } from "./semantic.js";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run check -- <file.zno>");
  process.exitCode = 2;
} else {
  try {
    const source = await readFile(path, "utf8");
    const result = analyzeSource(source);
    if (result.valid) {
      console.log("Semantic analysis passed.");
    } else {
      for (const diagnostic of result.diagnostics) {
        const { line, column } = diagnostic.location;
        console.error(`${path}:${line}:${column}: ${diagnostic.message}`);
      }
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
