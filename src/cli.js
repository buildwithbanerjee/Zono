#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { tokenize } from "./lexer.js";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run lex -- <file.zno>");
  process.exitCode = 2;
} else {
  try {
    const source = await readFile(path, "utf8");
    for (const token of tokenize(source)) {
      console.log(
        String(token.line).padStart(4) + ":" +
        String(token.column).padEnd(4) + " " +
        token.type.padEnd(12) + " " + JSON.stringify(token.value)
      );
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
